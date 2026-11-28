import type { User as DbUser } from '@prisma/client';
import type { ISODate, User } from '@estatehub/shared';

export function toIso(date: Date): ISODate;
export function toIso(date: Date | null | undefined): ISODate | null;
export function toIso(date: Date | null | undefined): ISODate | null {
  return date ? date.toISOString() : null;
}

type UserLike = Pick<DbUser, 'id' | 'email' | 'name' | 'role' | 'phone' | 'avatarUrl' | 'bio' | 'createdAt' | 'updatedAt'>;

/** Public representation of a user; never includes the password hash. */
export function toUserDto(user: UserLike): User {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    phone: user.phone ?? null,
    avatarUrl: user.avatarUrl ?? null,
    bio: user.bio ?? null,
    createdAt: toIso(user.createdAt),
    updatedAt: toIso(user.updatedAt),
  };
}

/** Prisma `select` matching `toUserDto` input. */
export const userPublicSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  phone: true,
  avatarUrl: true,
  bio: true,
  createdAt: true,
  updatedAt: true,
} as const;
