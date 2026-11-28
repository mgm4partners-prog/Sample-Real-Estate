import bcrypt from 'bcryptjs';
import { passwordIssues } from '@estatehub/shared';
import { env } from '../config';

export const MAX_PASSWORD_LENGTH = 72; // bcrypt only uses the first 72 bytes

export async function hashPassword(plain: string, rounds = env.BCRYPT_ROUNDS): Promise<string> {
  return bcrypt.hash(plain, rounds);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  if (!plain || !hash) return false;
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

/** Returns human-readable problems with the password (empty when acceptable). */
export function checkPasswordStrength(password: string): string[] {
  const issues = passwordIssues(password);
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_LENGTH) issues.push(`At most ${MAX_PASSWORD_LENGTH} bytes`);
  return issues;
}

let dummyHash: Promise<string> | null = null;

/** Burns comparable CPU time when a user is not found, to blunt account-enumeration timing attacks. */
export async function fakePasswordCheck(plain: string): Promise<false> {
  dummyHash ??= bcrypt.hash('timing-equalizer-password', env.BCRYPT_ROUNDS);
  await bcrypt.compare(plain, await dummyHash);
  return false;
}
