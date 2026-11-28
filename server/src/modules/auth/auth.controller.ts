import type { Request, Response } from 'express';
import type { AuthResponse, AuthTokens, User } from '@estatehub/shared';
import { HttpError } from '../../lib/httpError';
import type {
  ForgotPasswordInput,
  LoginInput,
  RefreshInput,
  RegisterInput,
  ResetPasswordInput,
} from './auth.schemas';
import * as authService from './auth.service';

// Bodies have already been parsed by `validate(...)` in auth.routes.ts.

function sessionMeta(req: Request): authService.SessionMeta {
  return { userAgent: req.get('user-agent') ?? undefined, ip: req.ip };
}

export async function register(req: Request, res: Response<AuthResponse>) {
  const result = await authService.register(req.body as RegisterInput, sessionMeta(req));
  res.status(201).json(result);
}

export async function login(req: Request, res: Response<AuthResponse>) {
  const result = await authService.login(req.body as LoginInput, sessionMeta(req));
  res.json(result);
}

export async function refresh(req: Request, res: Response<AuthTokens>) {
  res.setHeader('Cache-Control', 'no-store');
  const { refreshToken } = req.body as RefreshInput;
  res.json(await authService.refresh(refreshToken, sessionMeta(req)));
}

export async function logout(req: Request, res: Response) {
  await authService.logout((req.body as RefreshInput).refreshToken);
  res.status(204).end();
}

export async function me(req: Request, res: Response<User>) {
  if (!req.user) throw HttpError.unauthorized();
  res.json(await authService.getMe(req.user.id));
}

export async function forgotPassword(req: Request, res: Response) {
  await authService.forgotPassword(req.body as ForgotPasswordInput);
  res.status(204).end();
}

export async function resetPassword(req: Request, res: Response) {
  await authService.resetPassword(req.body as ResetPasswordInput);
  res.status(204).end();
}
