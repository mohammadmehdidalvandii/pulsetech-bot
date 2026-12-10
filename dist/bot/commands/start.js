import { logEvent } from '../../repositories/event.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import { buildUserKeyboard, USER_BUTTONS } from '../keyboards/user.keyboard.js';
import { MESSAGES } from '../messages.js';
function getErrorMessage(err) {
    return err instanceof Error ? err.message : String(err);
}
export function registerStartCommand(bot, pendingRegistrations) {
    async function handleStart(ctx) {
        if (!ctx.from) {
            return;
        }
        const telegramId = ctx.from.id;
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
            pendingRegistrations.set(telegramId, { step: 'AWAITING_EMAIL' });
            await ctx.reply(MESSAGES.WELCOME_NEW, {
                parse_mode: 'HTML',
                reply_markup: { remove_keyboard: true },
            });
        }
        catch (err) {
            const message = getErrorMessage(err);
            console.error('❌ Error in /start:', message);
            await logEvent('db_error', { command: '/start', error: message });
            await ctx.reply('⚠️ خطایی در پردازش درخواست رخ داد. لطفاً کمی بعد دوباره تلاش کنید.');
        }
    }
    bot.command('start', handleStart);
    bot.hears(USER_BUTTONS.START_AGAIN, handleStart);
}
