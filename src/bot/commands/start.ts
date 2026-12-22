import type { Bot, Context } from 'grammy';
import { logEvent } from '../../repositories/event.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import { ErrorSeverity, reportError } from '../../services/error.service.js';
import { executeDeepSummaryForUser } from '../handlers/deepSummary.js';
import type { PendingRegistrationMap } from '../handlers/registration.js';
import { buildUserKeyboard, USER_BUTTONS } from '../keyboards/user.keyboard.js';
import { MESSAGES } from '../messages.js';

function extractSummaryArticleId(ctx: Context): number | undefined {
  const rawMatch = typeof ctx.match === 'string' ? ctx.match.trim() : '';
  const match = rawMatch.match(/^sum_(\d+)$/);
  if (!match?.[1]) {
    return undefined;
  }

  const parsed = Number(match[1]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function extractReferralCode(ctx: Context): string | undefined {
  const rawMatch = typeof ctx.match === 'string' ? ctx.match.trim() : '';
  if (!rawMatch || rawMatch.startsWith('sum_')) {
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
    const summaryArticleId = extractSummaryArticleId(ctx);

    if (summaryArticleId !== undefined) {
      try {
        await executeDeepSummaryForUser(ctx, summaryArticleId);
      } catch (err: unknown) {
        await reportError({
          context: 'telegram.command.start.deep_summary',
          error: err,
          severity: ErrorSeverity.ERROR,
          meta: {
            telegram_id: telegramId,
            article_id: summaryArticleId,
          },
        });
        await ctx.reply('⚠️ خطایی در پردازش خلاصه‌سازی هوشمند رخ داد. لطفاً دوباره تلاش کنید.');
      }
      return;
    }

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
      await reportError({
        context: 'telegram.command.start',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          telegram_id: telegramId,
          ...(referralCode ? { referral_code: referralCode } : {}),
        },
      });
      await ctx.reply('⚠️ خطایی در پردازش درخواست رخ داد. لطفاً کمی بعد دوباره تلاش کنید.');
    }
  }

  bot.command('start', handleStart);
  bot.hears(USER_BUTTONS.START_AGAIN, handleStart);
}
