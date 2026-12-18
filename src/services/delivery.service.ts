import type { Bot } from 'grammy';
import { buildUserKeyboard } from '../bot/keyboards/user.keyboard.js';
import * as deliveryRepo from '../repositories/delivery.repo.js';
import { logEvent } from '../repositories/event.repo.js';
import * as userRepo from '../repositories/user.repo.js';
import type { Newsletter, User } from '../types/index.js';
import { isBlockedError, isNetworkError } from '../utils/telegramErrors.js';
import { sleep } from '../utils/time.js';
import { ErrorSeverity, reportError } from './error.service.js';
import {
  buildTelegramChunks,
  ensureArticlesForNewsletter,
  filterNewsletterForUser,
} from './splitter.service.js';

export type TelegramDeliveryRecipient = Pick<
  User,
  'id' | 'telegram_id' | 'delivery_channel' | 'subscribed_categories'
>;

export interface DeliverTelegramOptions {
  force?: boolean;
}

export type TelegramDeliveryOutcome =
  | 'skipped_channel'
  | 'skipped_no_matching_categories'
  | 'skipped_duplicate'
  | 'sent'
  | 'blocked'
  | 'pending'
  | 'failed';

export interface TelegramDeliveryResult {
  outcome: TelegramDeliveryOutcome;
}

function extractTelegramErrorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'description' in err) {
    const desc = (err as { description?: unknown }).description;
    if (typeof desc === 'string' && desc.length > 0) {
      return desc;
    }
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return 'Unknown Telegram error';
}

async function resolveBotUsername(bot: Bot): Promise<string | undefined> {
  if (bot.botInfo?.username) {
    return bot.botInfo.username;
  }

  try {
    await bot.init();
    if (bot.botInfo?.username) {
      return bot.botInfo.username;
    }
  } catch (err: unknown) {
    console.warn('⚠️ Failed to initialize bot info:', extractTelegramErrorMessage(err));
  }

  try {
    const me = await bot.api.getMe();
    return me.username;
  } catch (err: unknown) {
    console.warn(
      '⚠️ Failed to fetch bot username for deep links:',
      extractTelegramErrorMessage(err),
    );
    return undefined;
  }
}

async function sendChunkWithRetry(
  bot: Bot,
  chatId: string | number,
  text: string,
  isLastChunk = false,
  maxRetries = 2,
): Promise<void> {
  const lastChunkMarkup = isLastChunk ? buildUserKeyboard(true) : undefined;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await bot.api.sendMessage(chatId, text, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        ...(lastChunkMarkup ? { reply_markup: lastChunkMarkup } : {}),
      });
      return;
    } catch (err: unknown) {
      if (isNetworkError(err) && attempt < maxRetries) {
        await sleep(1200 * attempt);
        continue;
      }
      throw err;
    }
  }
}

export async function deliverNewsletterToUser(
  bot: Bot,
  user: TelegramDeliveryRecipient,
  newsletter: Newsletter,
  { force = false }: DeliverTelegramOptions = {},
): Promise<TelegramDeliveryResult> {
  const preferredChannel = user.delivery_channel || 'telegram';

  if (!force && preferredChannel === 'email') {
    return { outcome: 'skipped_channel' };
  }

  const filteredNewsletter = filterNewsletterForUser(newsletter, user.subscribed_categories);

  if (
    !Array.isArray(filteredNewsletter.content_blocks) ||
    filteredNewsletter.content_blocks.length === 0
  ) {
    return { outcome: 'skipped_no_matching_categories' };
  }

  let record: deliveryRepo.DeliverySummary;

  if (force) {
    record = await deliveryRepo.resetDeliveryForManualSend(user.id, newsletter.id, 'telegram');
  } else {
    const result = await deliveryRepo.createPendingIfNotExists(user.id, newsletter.id, 'telegram');

    record = result.record;

    if (result.alreadyExists && record.status === 'sent') {
      return { outcome: 'skipped_duplicate' };
    }
  }

  const botUsername = await resolveBotUsername(bot);

  const storedArticles = await ensureArticlesForNewsletter(newsletter).catch((err: unknown) => {
    console.warn('⚠️ Failed to parse newsletter articles:', extractTelegramErrorMessage(err));
    return [];
  });

  if (storedArticles.length === 0 || !botUsername) {
    console.warn('⚠️ Summary deep-links skipped:', {
      newsletterId: newsletter.id,
      articlesCount: storedArticles.length,
      hasBotUsername: Boolean(botUsername),
    });
  }

  const chunks = buildTelegramChunks(filteredNewsletter, storedArticles, botUsername);
  const currentAttempt = record.attempts + 1;

  try {
    for (const [index, chunk] of chunks.entries()) {
      if (index > 0) {
        await sleep(400);
      }

      const isLastChunk = index === chunks.length - 1;
      await sendChunkWithRetry(bot, user.telegram_id, chunk.text, isLastChunk);
    }

    await deliveryRepo.markAsSent(record.id, currentAttempt);
    if (!force) {
      await userRepo.incrementNewslettersReceived(user.id).catch(() => {});
    }

    return { outcome: 'sent' };
  } catch (err: unknown) {
    const errorMessage = extractTelegramErrorMessage(err);

    if (isBlockedError(err)) {
      await userRepo.updateStatus(user.id, 'blocked');
      await deliveryRepo.scheduleRetryOrFail(record.id, 99, 'User blocked the bot');

      await logEvent('user_blocked', {
        user_id: user.id,
        telegram_id: user.telegram_id,
      });

      return { outcome: 'blocked' };
    }

    const retryResult = await deliveryRepo.scheduleRetryOrFail(
      record.id,
      record.attempts,
      errorMessage,
    );

    const isFinalFailure = retryResult.status !== 'pending';

    await reportError({
      context: isFinalFailure ? 'delivery.final_failed' : 'delivery.retry_scheduled',
      error: err,
      severity: isFinalFailure ? ErrorSeverity.ERROR : ErrorSeverity.WARN,
      notifyAdmin: isFinalFailure,
      meta: {
        user_id: user.id,
        newsletter_id: newsletter.id,
        attempt: currentAttempt,
      },
    });

    return { outcome: retryResult.status };
  }
}