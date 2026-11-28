// Pure helpers for the messaging UI.
import type { Conversation, Message } from '@shared/types';

/** A message as shown in the thread: server messages plus optimistic local ones. */
export interface ThreadMessage extends Message {
  /** Client-side state for optimistic messages; undefined for confirmed server messages. */
  pending?: 'sending' | 'failed';
  /** Temp id used to reconcile an optimistic message with its server copy. */
  clientId?: string;
}

const time = (iso: string) => new Date(iso).getTime();

/**
 * Merge freshly fetched server messages into the current thread: de-duplicates by id,
 * keeps still-pending optimistic messages at the end, and sorts chronologically.
 */
export function mergeMessages(current: ThreadMessage[], incoming: Message[]): ThreadMessage[] {
  const byId = new Map<string, ThreadMessage>();
  for (const m of current) if (!m.pending) byId.set(m.id, m);
  for (const m of incoming) byId.set(m.id, m);
  const confirmed = [...byId.values()].sort((a, b) => time(a.createdAt) - time(b.createdAt) || a.id.localeCompare(b.id));
  const pending = current.filter((m) => m.pending);
  return [...confirmed, ...pending];
}

/** Replace an optimistic message with the server's copy (or drop it if the server copy already arrived). */
export function confirmOptimistic(current: ThreadMessage[], clientId: string, saved: Message): ThreadMessage[] {
  const alreadyThere = current.some((m) => !m.pending && m.id === saved.id);
  const without = current.filter((m) => m.clientId !== clientId);
  return alreadyThere ? without : mergeMessages(without, [saved]);
}

export function markFailed(current: ThreadMessage[], clientId: string): ThreadMessage[] {
  return current.map((m) => (m.clientId === clientId ? { ...m, pending: 'failed' } : m));
}

export function otherParticipant(conversation: Conversation, myId: string | undefined) {
  return conversation.participants.find((p) => p.id !== myId) ?? conversation.participants[0];
}

export interface MessageGroup {
  dayKey: string;
  dayLabel: string;
  runs: Array<{ senderId: string; mine: boolean; messages: ThreadMessage[] }>;
}

const GROUP_GAP_MS = 5 * 60 * 1000;

function dayLabel(d: Date, now: Date): string {
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-US', {
    weekday: diff < 7 ? 'long' : undefined,
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

/** Group by day, then into runs of consecutive messages from the same sender within 5 minutes. */
export function groupMessages(messages: ThreadMessage[], myId: string | undefined, now: Date = new Date()): MessageGroup[] {
  const groups: MessageGroup[] = [];
  for (const m of messages) {
    const d = new Date(m.createdAt);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    let group = groups[groups.length - 1];
    if (!group || group.dayKey !== key) {
      group = { dayKey: key, dayLabel: dayLabel(d, now), runs: [] };
      groups.push(group);
    }
    const run = group.runs[group.runs.length - 1];
    const prev = run?.messages[run.messages.length - 1];
    if (run && run.senderId === m.senderId && prev && time(m.createdAt) - time(prev.createdAt) < GROUP_GAP_MS) {
      run.messages.push(m);
    } else {
      group.runs.push({ senderId: m.senderId, mine: m.senderId === myId, messages: [m] });
    }
  }
  return groups;
}

/** Conversations sorted by most recent activity. */
export function sortConversations(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => {
    const ta = time(a.lastMessage?.createdAt ?? a.updatedAt);
    const tb = time(b.lastMessage?.createdAt ?? b.updatedAt);
    return tb - ta;
  });
}

export function totalUnread(list: Conversation[]): number {
  return list.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
}
