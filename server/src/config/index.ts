export { env, envSchema, loadEnv, isProduction, isTest, uploadDir } from './env';
export type { Env } from './env';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
