import type { Bot, Context } from 'grammy';
import { logEvent } from '../../repositories/event.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import type { PendingRegistrationMap } from '../handlers/registration.js';
import { buildUserKeyboard, USER_BUTTONS } from '../keyboards/user.keyboard.js';
import { MESSAGES } from '../messages.js';

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function extractReferralCode(ctx: Context): string | undefined {
  const rawMatch = typeof ctx.match === 'string' ? ctx.match.trim() : '';
  if (!rawMatch) {
    return undefined;
  }

  const normalized = rawMatch.startsWith('ref_') ? rawMatch.slice(4).trim() : rawMatch;
  if (!/^[a-zA-Z0-9]{4,16}$/.test(normalized)) {
    return undefined;
  }

  return normalized.toUpperCase();
}

export function registerStartCommand<C extends Context = Context>(
  bot: Bot<C>,
  pendingRegistrations: PendingRegistrationMap,
): void {
  async function handleStart(ctx: C): Promise<void> {
    if (!ctx.from) {
      return;
    }

    const telegramId = ctx.from.id;
    const referralCode = extractReferralCode(ctx);

    try {
      const existingUser = await userRepo.findByTelegramId(telegramId);

      if (existingUser) {
        pendingRegistrations.delete(telegramId);

        if (existingUser.status === 'active') {
          await ctx.reply(MESSAGES.ALREADY_ACTIVE, {
            parse_mode: 'HTML',
            reply_markup: buildUserKeyboard(true),
          });
          return;
        }

        await userRepo.updateStatus(existingUser.id, 'active');
        await logEvent('subscription_reactivated', {
          user_id: existingUser.id,
          telegram_id: telegramId,
          previous_status: existingUser.status,
        });

        await ctx.reply(MESSAGES.REACTIVATED, {
          parse_mode: 'HTML',
          reply_markup: buildUserKeyboard(true),
        });
        return;
      }

      pendingRegistrations.set(telegramId, {
        step: 'AWAITING_EMAIL',
        ...(referralCode ? { referralCode } : {}),
      });

      await ctx.reply(MESSAGES.WELCOME_NEW, {
        parse_mode: 'HTML',
        reply_markup: { remove_keyboard: true },
      });
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      console.error('❌ Error in /start:', message);
      await logEvent('db_error', { command: '/start', error: message });
      await ctx.reply('⚠️ خطایی در پردازش درخواست رخ داد. لطفاً کمی بعد دوباره تلاش کنید.');
    }
  }

  bot.command('start', handleStart);
  bot.hears(USER_BUTTONS.START_AGAIN, handleStart);
}
