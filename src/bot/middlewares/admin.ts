import type { Context } from 'grammy';
import { env } from '../../config/env.js';

export function isAdmin(ctx: Context): boolean {
  const senderId = String(ctx.from?.id ?? '');
  const adminId = String(env.adminTelegramId ?? '').trim();
  return Boolean(adminId && senderId === adminId);
}
