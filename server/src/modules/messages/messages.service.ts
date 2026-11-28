import type { Prisma } from '@prisma/client';
import type { Conversation, Message } from '@estatehub/shared';
import { prisma, logger, HttpError } from '../../lib';
import { publicUserSelect, toMessageDto } from '../common/mappers';
import { createNotification } from '../notifications/notifications.service';
import type { ListConversationsQuery, ListMessagesQuery, StartConversationBody } from './messages.schemas';

const log = logger.child({ module: 'messages' });

const ISO_PREFIX = /^\d{4}-\d{2}-\d{2}T/;

const conversationInclude = {
  participants: { include: { user: { select: publicUserSelect } }, orderBy: { joinedAt: 'asc' } },
  messages: { orderBy: { createdAt: 'desc' }, take: 1 },
} satisfies Prisma.ConversationInclude;

type ConversationRow = Prisma.ConversationGetPayload<{ include: typeof conversationInclude }>;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toConversationDto(row: ConversationRow, unreadCount: number): Conversation {
  const last = row.messages[0];
  return {
    id: row.id,
    participants: row.participants.map((p) => ({ id: p.user.id, name: p.user.name, avatarUrl: p.user.avatarUrl })),
    propertyId: row.propertyId,
    lastMessage: last ? toMessageDto(last) : null,
    unreadCount,
    updatedAt: (last && last.createdAt > row.updatedAt ? last.createdAt : row.updatedAt).toISOString(),
  };
}

/** Messages from other participants newer than the user's read marker. */
function unreadWhere(conversationId: string, userId: string, lastReadAt: Date | null): Prisma.MessageWhereInput {
  return {
    conversationId,
    senderId: { not: userId },
    ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
  };
}

async function unreadCountFor(conversationId: string, userId: string, lastReadAt: Date | null): Promise<number> {
  return prisma.message.count({ where: unreadWhere(conversationId, userId, lastReadAt) });
}

async function requireParticipant(conversationId: string, userId: string) {
  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  // 404 rather than 403 so conversation ids cannot be probed.
  if (!participant) throw HttpError.notFound('Conversation not found');
  return participant;
}

async function loadConversationDto(conversationId: string, userId: string): Promise<Conversation> {
  const row = await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId }, include: conversationInclude });
  const me = row.participants.find((p) => p.userId === userId);
  return toConversationDto(row, await unreadCountFor(row.id, userId, me?.lastReadAt ?? null));
}

/** Notify recipients only for the first unread message, so a burst of messages yields one notification. */
async function notifyRecipients(
  conversationId: string,
  sender: { id: string; name: string },
  body: string,
  messageCreatedAt: Date,
): Promise<void> {
  try {
    const others = await prisma.conversationParticipant.findMany({
      where: { conversationId, userId: { not: sender.id } },
      select: { userId: true, lastReadAt: true },
    });
    const preview = body.length > 120 ? `${body.slice(0, 119)}…` : body;
    for (const other of others) {
      const earlierUnread = await prisma.message.count({
        where: {
          ...unreadWhere(conversationId, other.userId, other.lastReadAt),
          createdAt: { ...(other.lastReadAt ? { gt: other.lastReadAt } : {}), lt: messageCreatedAt },
        },
      });
      if (earlierUnread > 0) continue;
      await createNotification({
        userId: other.userId,
        type: 'message',
        title: `New message from ${sender.name}`,
        body: preview,
        link: `/messages/${conversationId}`,
      });
    }
  } catch (err) {
    log.warn({ err, conversationId }, 'Failed to notify message recipients');
  }
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------

export async function listConversations(userId: string, query: ListConversationsQuery): Promise<Conversation[]> {
  const memberships = await prisma.conversationParticipant.findMany({
    where: { userId },
    select: { conversationId: true, lastReadAt: true },
  });
  if (!memberships.length) return [];
  const lastReadBy = new Map(memberships.map((m) => [m.conversationId, m.lastReadAt]));

  const rows = await prisma.conversation.findMany({
    where: { id: { in: memberships.map((m) => m.conversationId) }, messages: { some: {} } },
    include: conversationInclude,
    orderBy: { updatedAt: 'desc' },
    take: query.limit,
  });

  const counts = await Promise.all(
    rows.map((row) => unreadCountFor(row.id, userId, lastReadBy.get(row.id) ?? null)),
  );
  const out = rows.map((row, i) => toConversationDto(row, counts[i]));
  return query.unreadOnly ? out.filter((c) => c.unreadCount > 0) : out;
}

/** Total unread messages across all of the user's conversations (header badge). */
export async function totalUnread(userId: string): Promise<number> {
  const memberships = await prisma.conversationParticipant.findMany({
    where: { userId },
    select: { conversationId: true, lastReadAt: true },
  });
  const counts = await Promise.all(memberships.map((m) => unreadCountFor(m.conversationId, userId, m.lastReadAt)));
  return counts.reduce((a, b) => a + b, 0);
}

/**
 * Starts (or resumes) a one-to-one conversation and posts the first message.
 * A pair of users has at most one conversation per property (or one general
 * conversation when no property is given).
 */
export async function startConversation(
  sender: { id: string },
  input: StartConversationBody,
): Promise<{ conversation: Conversation; created: boolean }> {
  if (input.recipientId === sender.id) throw HttpError.badRequest('You cannot start a conversation with yourself');

  const [recipient, me] = await Promise.all([
    prisma.user.findUnique({ where: { id: input.recipientId }, select: { id: true } }),
    prisma.user.findUniqueOrThrow({ where: { id: sender.id }, select: { id: true, name: true } }),
  ]);
  if (!recipient) throw HttpError.notFound('Recipient not found');

  const propertyId = input.propertyId ?? null;
  if (propertyId) {
    const exists = await prisma.property.count({ where: { id: propertyId } });
    if (!exists) throw HttpError.notFound('Property not found');
  }

  const existing = await prisma.conversation.findFirst({
    where: {
      propertyId,
      AND: [{ participants: { some: { userId: sender.id } } }, { participants: { some: { userId: recipient.id } } }],
      participants: { every: { userId: { in: [sender.id, recipient.id] } } },
    },
    select: { id: true },
  });

  const now = new Date();
  const { conversationId, message } = await prisma.$transaction(async (tx) => {
    const conversationId =
      existing?.id ??
      (
        await tx.conversation.create({
          data: {
            propertyId,
            participants: { create: [{ userId: sender.id, lastReadAt: now }, { userId: recipient.id }] },
          },
          select: { id: true },
        })
      ).id;
    const message = await tx.message.create({ data: { conversationId, senderId: sender.id, body: input.body } });
    await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: message.createdAt } });
    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: sender.id } },
      data: { lastReadAt: message.createdAt },
    });
    return { conversationId, message };
  });

  void notifyRecipients(conversationId, me, input.body, message.createdAt);
  log.info({ conversationId, created: !existing }, 'Conversation started');
  return { conversation: await loadConversationDto(conversationId, sender.id), created: !existing };
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

async function resolveBeforeCursor(conversationId: string, before?: string): Promise<Date | undefined> {
  if (!before) return undefined;
  if (ISO_PREFIX.test(before)) {
    const d = new Date(before);
    if (Number.isNaN(d.getTime())) throw HttpError.badRequest('Invalid "before" timestamp');
    return d;
  }
  const anchor = await prisma.message.findFirst({
    where: { id: before, conversationId },
    select: { createdAt: true },
  });
  if (!anchor) throw HttpError.badRequest('Unknown "before" message id');
  return anchor.createdAt;
}

/**
 * Returns up to `limit` messages older than the cursor, oldest first, so the
 * client can prepend the page above what it already shows.
 */
export async function listMessages(userId: string, conversationId: string, query: ListMessagesQuery): Promise<Message[]> {
  await requireParticipant(conversationId, userId);
  const before = await resolveBeforeCursor(conversationId, query.before);
  const rows = await prisma.message.findMany({
    where: { conversationId, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit,
  });
  return rows.reverse().map(toMessageDto);
}

export async function sendMessage(senderId: string, conversationId: string, body: string): Promise<Message> {
  await requireParticipant(conversationId, senderId);
  const sender = await prisma.user.findUniqueOrThrow({ where: { id: senderId }, select: { id: true, name: true } });

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({ data: { conversationId, senderId, body } });
    await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: created.createdAt } });
    // Sending implies the sender has seen everything up to now.
    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: senderId } },
      data: { lastReadAt: created.createdAt },
    });
    return created;
  });

  void notifyRecipients(conversationId, sender, body, message.createdAt);
  return toMessageDto(message);
}

/** Advances the read marker and stamps `readAt` on messages the user received. */
export async function markRead(userId: string, conversationId: string): Promise<{ updated: number }> {
  await requireParticipant(conversationId, userId);
  const now = new Date();
  const [result] = await prisma.$transaction([
    prisma.message.updateMany({
      where: { conversationId, senderId: { not: userId }, readAt: null, createdAt: { lte: now } },
      data: { readAt: now },
    }),
    prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: now },
    }),
  ]);
  return { updated: result.count };
}
