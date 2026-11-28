import { z } from 'zod';
import { checkPasswordStrength } from '../../lib/password';

export const emailSchema = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(254)
  .email('Enter a valid email address');

export const strongPasswordSchema = z
  .string({ required_error: 'Password is required' })
  .superRefine((value, ctx) => {
    for (const issue of checkPasswordStrength(value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Password needs: ${issue}` });
    }
  });

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: emailSchema,
  password: strongPasswordSchema,
  role: z.enum(['buyer', 'agent']).default('buyer'),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(256),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20, 'Invalid refresh token').max(512),
});

export const logoutSchema = refreshSchema;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'Invalid reset token').max(512),
  password: strongPasswordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
