import * as userRepo from '../repositories/user.repo.js';
import * as deliveryRepo from '../repositories/delivery.repo.js';
import { logEvent } from '../repositories/event.repo.js';
import { buildTelegramMessages, filterNewsletterForUser, } from './splitter.service.js';
import { reportError, ErrorSeverity } from './error.service.js';
import { sleep } from '../utils/time.js';
import { isNetworkError, isBlockedError } from '../utils/telegramErrors.js';
import { buildUserKeyboard, buildShareNewsletterKeyboard, } from '../bot/keyboards/user.keyboard.js';
async function sendChunkWithRetry(bot, chatId, text, isLastChunk = false, maxRetries = 2) {
    const lastChunkMarkup = isLastChunk
        ? buildShareNewsletterKeyboard(bot.botInfo?.username) || buildUserKeyboard(true)
        : undefined;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await bot.api.sendMessage(chatId, text, {
                parse_mode: 'HTML',
                link_preview_options: { is_disabled: true },
                ...(lastChunkMarkup ? { reply_markup: lastChunkMarkup } : {}),
            });
        }
        catch (err) {
            if (isNetworkError(err) && attempt < maxRetries) {
                await sleep(1200 * attempt);
                continue;
            }
            throw err;
        }
    }
}
export async function deliverNewsletterToUser(bot, user, newsletter, { force = false } = {}) {
    const preferredChannel = user.delivery_channel || 'telegram';
    if (!force && preferredChannel === 'email') {
        return { outcome: 'skipped_channel' };
    }
    const filteredNewsletter = filterNewsletterForUser(newsletter, user.subscribed_categories);
    if (!Array.isArray(filteredNewsletter.content_blocks) ||
        filteredNewsletter.content_blocks.length === 0) {
        return { outcome: 'skipped_no_matching_categories' };
    }
    let record;
    if (force) {
        record = await deliveryRepo.resetDeliveryForManualSend(user.id, newsletter.id, 'telegram');
    }
    else {
        const result = await deliveryRepo.createPendingIfNotExists(user.id, newsletter.id, 'telegram');
        record = result.record;
        if (result.alreadyExists && record.status === 'sent') {
            return { outcome: 'skipped_duplicate' };
        }
    }
    const messages = buildTelegramMessages(filteredNewsletter);
    const currentAttempt = record.attempts + 1;
    try {
        for (let i = 0; i < messages.length; i++) {
            if (i > 0)
                await sleep(400);
            const isLastChunk = i === messages.length - 1;
            await sendChunkWithRetry(bot, user.telegram_id, messages[i], isLastChunk);
        }
        await deliveryRepo.markAsSent(record.id, currentAttempt);
        return { outcome: 'sent' };
    }
    catch (err) {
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
        const retryResult = await deliveryRepo.scheduleRetryOrFail(record.id, record.attempts, errorMessage);
        const isFinalFailure = retryResult.status !== 'pending';
        await reportError({
            context: isFinalFailure
                ? 'delivery.final_failed'
                : 'delivery.retry_scheduled',
            error: err,
            severity: isFinalFailure
                ? ErrorSeverity.ERROR
                : ErrorSeverity.WARN,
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
