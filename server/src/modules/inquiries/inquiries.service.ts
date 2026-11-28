import type { Prisma } from '@prisma/client';
import type { Inquiry, InquiryStatus, Paginated, UserRole } from '@estatehub/shared';
import { prisma, logger, HttpError, paginate, buildPaginated, mailer, env } from '../../lib';
import { propertySummarySelect, toInquiryDto } from '../common/mappers';
import { findAgentProfileId, resolveAgentProfileId } from '../common/access';
import { createNotification } from '../notifications/notifications.service';
import type { CreateInquiryBody, ListInquiriesQuery, SentInquiriesQuery } from './inquiries.schemas';

const log = logger.child({ module: 'inquiries' });

/** An identical inquiry from the same sender inside this window is treated as a double submit. */
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
/** Statuses on which a listing still accepts inquiries. */
const INQUIRABLE_STATUSES = ['active', 'pending'] as const;

export interface Actor {
  id: string;
  role: UserRole;
}

/**
 * Inquiry workflow. `closed` inquiries may be re-opened (back to `contacted`)
 * when a lead resurfaces; nothing returns to `new` once handled.
 */
export const INQUIRY_TRANSITIONS: Readonly<Record<InquiryStatus, readonly InquiryStatus[]>> = {
  new: ['contacted', 'closed'],
  contacted: ['closed'],
  closed: ['contacted'],
};

export function canTransitionInquiry(from: InquiryStatus, to: InquiryStatus): { ok: boolean; reason?: string } {
  if (from === to) return { ok: false, reason: `Inquiry is already ${to}` };
  if (!INQUIRY_TRANSITIONS[from].includes(to)) return { ok: false, reason: `Cannot change inquiry from ${from} to ${to}` };
  return { ok: true };
}

const inquiryInclude = { property: { select: propertySummarySelect } } satisfies Prisma.InquiryInclude;

// ---------------------------------------------------------------------------
// Create (public)
// ---------------------------------------------------------------------------

export async function createInquiry(input: CreateInquiryBody, actor?: Actor): Promise<{ inquiry: Inquiry; created: boolean }> {
  const property = await prisma.property.findUnique({
    where: { id: input.propertyId },
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      agent: { select: { userId: true, user: { select: { email: true, name: true } } } },
    },
  });
  if (!property) throw HttpError.notFound('Property not found');
  if (!(INQUIRABLE_STATUSES as readonly string[]).includes(property.status)) {
    throw HttpError.badRequest('This listing is no longer accepting inquiries');
  }
  if (actor && actor.id === property.agent.userId) {
    throw HttpError.badRequest('You cannot send an inquiry about your own listing');
  }

  const duplicate = await prisma.inquiry.findFirst({
    where: {
      propertyId: input.propertyId,
      email: input.email,
      message: input.message,
      createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
    },
    include: inquiryInclude,
  });
  if (duplicate) return { inquiry: toInquiryDto(duplicate), created: false };

  const row = await prisma.inquiry.create({
    data: {
      propertyId: input.propertyId,
      userId: actor?.id ?? null,
      name: input.name,
      email: input.email,
      phone: input.phone,
      message: input.message,
    },
    include: inquiryInclude,
  });
  log.info({ inquiryId: row.id, propertyId: row.propertyId }, 'Inquiry received');

  void notifyAgent(row.id, property, input);
  return { inquiry: toInquiryDto(row), created: true };
}

async function notifyAgent(
  inquiryId: string,
  property: { id: string; title: string; slug: string; agent: { userId: string; user: { email: string; name: string } } },
  input: CreateInquiryBody,
): Promise<void> {
  const preview = input.message.length > 140 ? `${input.message.slice(0, 139)}…` : input.message;
  await createNotification({
    userId: property.agent.userId,
    type: 'inquiry',
    title: `New inquiry: ${property.title}`,
    body: `${input.name} (${input.email}) wrote: ${preview}`,
    link: `/dashboard/inquiries?highlight=${inquiryId}`,
  });
  try {
    await mailer.send({
      to: property.agent.user.email,
      subject: `New inquiry about ${property.title}`,
      text: [
        `Hi ${property.agent.user.name},`,
        '',
        `${input.name} sent an inquiry about "${property.title}".`,
        '',
        `Email: ${input.email}`,
        ...(input.phone ? [`Phone: ${input.phone}`] : []),
        '',
        input.message,
        '',
        `Listing: ${env.CLIENT_URL}/properties/${property.slug}`,
        `Manage inquiries: ${env.CLIENT_URL}/dashboard/inquiries`,
      ].join('\n'),
    });
  } catch (err) {
    log.warn({ err, inquiryId }, 'Inquiry email to agent failed');
  }
}

// ---------------------------------------------------------------------------
// Agent / admin views
// ---------------------------------------------------------------------------

async function scopeForActor(actor: Actor, requestedAgentId?: string): Promise<Prisma.InquiryWhereInput> {
  if (actor.role === 'admin') {
    if (!requestedAgentId) return {};
    return { property: { agentId: await resolveAgentProfileId(requestedAgentId) } };
  }
  const agentId = await findAgentProfileId(actor.id);
  if (!agentId) throw HttpError.forbidden('An agent profile is required for this action');
  return { property: { agentId } };
}

export async function listForAgent(actor: Actor, query: ListInquiriesQuery): Promise<Paginated<Inquiry>> {
  const and: Prisma.InquiryWhereInput[] = [await scopeForActor(actor, query.agentId)];
  if (query.status) and.push({ status: query.status });
  if (query.propertyId) and.push({ propertyId: query.propertyId });
  if (query.q) {
    and.push({
      OR: [
        { name: { contains: query.q, mode: 'insensitive' } },
        { email: { contains: query.q, mode: 'insensitive' } },
        { message: { contains: query.q, mode: 'insensitive' } },
        { property: { title: { contains: query.q, mode: 'insensitive' } } },
      ],
    });
  }
  const where: Prisma.InquiryWhereInput = { AND: and };
  const { skip, take } = paginate(query.page, query.pageSize);
  const [rows, total] = await prisma.$transaction([
    prisma.inquiry.findMany({
      where,
      // New leads first, then most recent.
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: inquiryInclude,
      skip,
      take,
    }),
    prisma.inquiry.count({ where }),
  ]);
  return buildPaginated(rows.map(toInquiryDto), total, query.page, take);
}

/** Inquiries the signed-in user has sent (buyer's "My inquiries"). */
export async function listSent(userId: string, query: SentInquiriesQuery): Promise<Paginated<Inquiry>> {
  const where: Prisma.InquiryWhereInput = { userId };
  const { skip, take } = paginate(query.page, query.pageSize);
  const [rows, total] = await prisma.$transaction([
    prisma.inquiry.findMany({ where, orderBy: { createdAt: 'desc' }, include: inquiryInclude, skip, take }),
    prisma.inquiry.count({ where }),
  ]);
  return buildPaginated(rows.map(toInquiryDto), total, query.page, take);
}

export async function updateStatus(actor: Actor, id: string, status: InquiryStatus): Promise<Inquiry> {
  const existing = await prisma.inquiry.findUnique({
    where: { id },
    include: { property: { select: { agent: { select: { userId: true } } } } },
  });
  if (!existing) throw HttpError.notFound('Inquiry not found');
  if (actor.role !== 'admin' && existing.property.agent.userId !== actor.id) {
    // Do not reveal that the inquiry exists.
    throw HttpError.notFound('Inquiry not found');
  }
  const check = canTransitionInquiry(existing.status, status);
  if (!check.ok) throw HttpError.badRequest(check.reason ?? 'Invalid status transition', { from: existing.status, to: status });

  const row = await prisma.inquiry.update({ where: { id }, data: { status }, include: inquiryInclude });
  log.info({ inquiryId: id, from: existing.status, to: status, by: actor.id }, 'Inquiry status changed');
  return toInquiryDto(row);
}

/** Count of unhandled inquiries for an agent (dashboard badge). */
export async function countNewForAgent(agentProfileId: string): Promise<number> {
  return prisma.inquiry.count({ where: { status: 'new', property: { agentId: agentProfileId } } });
}
