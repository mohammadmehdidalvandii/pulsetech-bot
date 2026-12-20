import type { Bot, Context } from 'grammy';
import { ErrorSeverity, reportError } from '../../services/error.service.js';
import { isAdmin } from '../middlewares/admin.js';

export async function triggerAdminTestError(ctx: Context): Promise<void> {
  const senderId = String(ctx.from?.id ?? '');

  if (!isAdmin(ctx)) {
    console.warn(`⚠️ Unauthorized /testerror attempt from senderId=${senderId}`);
    return;
  }

  const fullName = [ctx.from?.first_name, ctx.from?.last_name].filter(Boolean).join(' ');

  await ctx.reply('🧪 در حال شبیه‌سازی یک خطای تستی...');

  await reportError({
    context: 'admin.test_command',
    error: new Error('Simulated test error triggered by admin'),
    severity: ErrorSeverity.ERROR,
    meta: {
      telegram_id: senderId,
      username: ctx.from?.username ?? undefined,
      full_name: fullName || undefined,
      environment: process.env.NODE_ENV ?? 'development',
    },
  });
}

export function registerTestErrorCommand<C extends Context = Context>(bot: Bot<C>): void {
  bot.hears(/^\/testerror$/i, triggerAdminTestError);
}
