import { z } from 'zod';
import { emailSchema, strongPasswordSchema } from '../auth/auth.schemas';

const phoneSchema = z
  .string()
  .trim()
  .max(32)
  .regex(/^[+()\d\s.-]{7,32}$/, 'Enter a valid phone number');

const nullableText = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), schema.nullable());

const avatarUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => /^https?:\/\//i.test(v) || v.startsWith('/uploads/'), 'Avatar must be an http(s) URL or an uploaded file');

const profileFields = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: emailSchema,
  phone: nullableText(phoneSchema),
  avatarUrl: nullableText(avatarUrlSchema),
  bio: nullableText(z.string().trim().max(2000)),
};

export const updateMeSchema = z
  .object(profileFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(256),
    newPassword: strongPasswordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'New password must differ from the current password',
    path: ['newPassword'],
  });

export const userRoleSchema = z.enum(['buyer', 'agent', 'admin']);

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  role: userRoleSchema.optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['newest', 'oldest', 'name']).default('newest'),
});

export const adminUpdateUserSchema = z
  .object({ ...profileFields, role: userRoleSchema })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export const userIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
