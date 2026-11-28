import type { Request } from 'express';
import type { UserRole } from '@estatehub/shared';
import { HttpError, prisma } from '../../lib';

/** Returns the authenticated user or throws 401. Use after `authenticate`. */
export function currentUser(req: Request): { id: string; role: UserRole } {
  if (!req.user) throw HttpError.unauthorized('Authentication required');
  return req.user;
}

/** Loads the agent profile of a user, or throws 403 if the user is not an agent. */
export async function requireAgentProfile(userId: string) {
  const profile = await prisma.agentProfile.findUnique({ where: { userId } });
  if (!profile) throw HttpError.forbidden('An agent profile is required for this action');
  return profile;
}

/** Agent profile id of the user, or null when they have none. */
export async function findAgentProfileId(userId: string): Promise<string | null> {
  const profile = await prisma.agentProfile.findUnique({ where: { userId }, select: { id: true } });
  return profile?.id ?? null;
}

/**
 * Resolves an agent identifier that may be either an AgentProfile id or the
 * agent's User id (clients often only know the user). Throws 404 if neither.
 */
export async function resolveAgentProfileId(idOrUserId: string): Promise<string> {
  const profile = await prisma.agentProfile.findFirst({
    where: { OR: [{ id: idOrUserId }, { userId: idOrUserId }] },
    select: { id: true },
  });
  if (!profile) throw HttpError.notFound('Agent not found');
  return profile.id;
}

/** Strips undefined keys so partial updates don't clobber columns. */
export function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}
