import { HttpError } from 'grammy';
import * as userRepo from '../repositories/user.repo.js';
import * as deliveryRepo from '../repositories/delivery.repo.js';
import { logEvent } from '../repositories/event.repo.js';
import { buildTelegramMessages } from './splitter.service.js';
import { reportError, ErrorSeverity } from './error.service.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isNetworkError(err) {
  return (
    err instanceof HttpError ||
    String(err?.message || '').includes('Network request for')
  );
}

function isBlockedError(err) {
  const description = err?.description || err?.message || '';
  return (
    err?.error_code === 403 ||
    description.includes('bot was blocked by the user') ||
    description.includes('user is deactivated')
  );
}

async function sendChunkWithRetry(bot, chatId, text, maxRetries = 2) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await bot.api.sendMessage(chatId, text, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      });
    } catch (err) {
      if (isNetworkError(err) && attempt < maxRetries) {
        await sleep(1200 * attempt);
        continue;
      }
      throw err;
    }
  }
}

export async function deliverNewsletterToUser(bot, user, newsletter) {
  const { record, alreadyExists } = await deliveryRepo.createPendingIfNotExists(
    user.id,
    newsletter.id
  );

  if (alreadyExists && record.status === 'sent') {
    return { outcome: 'skipped_duplicate' };
  }

  const messages = buildTelegramMessages(newsletter);
  const currentAttempt = record.attempts + 1;

  try {
    for (let i = 0; i < messages.length; i++) {
      if (i > 0) await sleep(400);
      await sendChunkWithRetry(bot, user.telegram_id, messages[i]);
    }

    await deliveryRepo.markAsSent(record.id, currentAttempt);
    return { outcome: 'sent' };
  } catch (err) {
    const errorMessage = err?.description || err?.message || 'Unknown Telegram error';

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
      errorMessage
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