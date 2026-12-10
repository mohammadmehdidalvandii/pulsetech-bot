import type { Bot, Context } from 'grammy';
import { logEvent } from '../../repositories/event.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import { buildUserKeyboard, USER_BUTTONS } from '../keyboards/user.keyboard.js';
import { formatStatusMessage, MESSAGES } from '../messages.js';

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function registerStatusCommand<C extends Context = Context>(bot: Bot<C>): void {
  async function handleStatus(ctx: C): Promise<void> {
    if (!ctx.from) {
      return;
    }

    try {
      const user = await userRepo.findByTelegramId(ctx.from.id);

      if (!user) {
        await ctx.reply(MESSAGES.STATUS_NOT_FOUND, {
          parse_mode: 'HTML',
          reply_markup: { remove_keyboard: true },
        });
        return;
      }

      await ctx.reply(formatStatusMessage(user), {
        parse_mode: 'HTML',
        reply_markup: buildUserKeyboard(user.status === 'active'),
      });
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      console.error('❌ Error in /status:', message);
      await logEvent('db_error', { command: '/status', error: message });
      await ctx.reply('⚠️ خطایی در دریافت وضعیت رخ داد. لطفاً دوباره تلاش کنید.');
    }
  }

  bot.command('status', handleStatus);
  bot.hears(USER_BUTTONS.STATUS, handleStatus);
}
