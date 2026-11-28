import type { Request, Response } from 'express';
import type { Paginated, User } from '@estatehub/shared';
import { HttpError } from '../../lib/httpError';
import type { AdminUpdateUserInput, ChangePasswordInput, ListUsersQuery, UpdateMeInput } from './users.schemas';
import * as usersService from './users.service';

function currentUserId(req: Request): string {
  if (!req.user) throw HttpError.unauthorized();
  return req.user.id;
}

export async function updateMe(req: Request, res: Response<User>) {
  res.json(await usersService.updateMe(currentUserId(req), req.body as UpdateMeInput));
}

export async function changePassword(req: Request, res: Response) {
  await usersService.changePassword(currentUserId(req), req.body as ChangePasswordInput);
  res.status(204).end();
}

export async function list(req: Request, res: Response<Paginated<User>>) {
  res.json(await usersService.listUsers(req.query as unknown as ListUsersQuery));
}

export async function update(req: Request, res: Response<User>) {
  res.json(await usersService.adminUpdateUser(currentUserId(req), req.params.id, req.body as AdminUpdateUserInput));
}

export async function remove(req: Request, res: Response) {
  await usersService.removeUser(currentUserId(req), req.params.id);
  res.status(204).end();
}
