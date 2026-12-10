import * as userRepo from '../../repositories/user.repo.js';
import { logEvent } from '../../repositories/event.repo.js';
import { MESSAGES } from '../messages.js';
import { USER_BUTTONS, buildUserKeyboard } from '../keyboards/user.keyboard.js';
export function registerStartCommand(bot, pendingRegistrations) {
    async function handleStart(ctx) {
        const telegramId = ctx.from.id;
        try {
            const existingUser = await userRepo.findByTelegramId(telegramId);
            if (existingUser) {
                pendingRegistrations.delete(telegramId);
                if (existingUser.status === 'active') {
                    return ctx.reply(MESSAGES.ALREADY_ACTIVE, {
                        parse_mode: 'HTML',
                        reply_markup: buildUserKeyboard(true),
                    });
                }
                await userRepo.updateStatus(existingUser.id, 'active');
                await logEvent('subscription_reactivated', {
                    user_id: existingUser.id,
                    telegram_id: telegramId,
                    previous_status: existingUser.status,
                });
                return ctx.reply(MESSAGES.REACTIVATED, {
                    parse_mode: 'HTML',
                    reply_markup: buildUserKeyboard(true),
                });
            }
            pendingRegistrations.set(telegramId, { step: 'AWAITING_EMAIL' });
            return ctx.reply(MESSAGES.WELCOME_NEW, {
                parse_mode: 'HTML',
                reply_markup: { remove_keyboard: true },
            });
        }
        catch (err) {
            console.error('❌ Error in /start:', err.message);
            await logEvent('db_error', { command: '/start', error: err.message });
            return ctx.reply('⚠️ خطایی در پردازش درخواست رخ داد. لطفاً کمی بعد دوباره تلاش کنید.');
        }
    }
    bot.command('start', handleStart);
    bot.hears(USER_BUTTONS.START_AGAIN, handleStart);
}
