import * as userRepo from '../../repositories/user.repo.js';
import { logEvent } from '../../repositories/event.repo.js';
import { MESSAGES } from '../messages.js';
import { USER_BUTTONS, buildUserKeyboard } from '../keyboards/user.keyboard.js';
export function registerStopCommand(bot, pendingRegistrations) {
    async function handleStop(ctx) {
        const telegramId = ctx.from.id;
        pendingRegistrations.delete(telegramId);
        try {
            const user = await userRepo.findByTelegramId(telegramId);
            if (!user) {
                return ctx.reply(MESSAGES.STATUS_NOT_FOUND, {
                    parse_mode: 'HTML',
                    reply_markup: { remove_keyboard: true },
                });
            }
            if (user.status === 'unsubscribed') {
                return ctx.reply(MESSAGES.ALREADY_UNSUBSCRIBED, {
                    parse_mode: 'HTML',
                    reply_markup: buildUserKeyboard(false),
                });
            }
            await userRepo.updateStatus(user.id, 'unsubscribed');
            await logEvent('subscription_stopped', {
                user_id: user.id,
                telegram_id: telegramId,
            });
            return ctx.reply(MESSAGES.UNSUBSCRIBED, {
                parse_mode: 'HTML',
                reply_markup: buildUserKeyboard(false),
            });
        }
        catch (err) {
            console.error('❌ Error in /stop:', err.message);
            await logEvent('db_error', { command: '/stop', error: err.message });
            return ctx.reply('⚠️ خطایی در لغو اشتراک رخ داد. لطفاً دوباره تلاش کنید.');
        }
    }
    bot.hears(USER_BUTTONS.STOP, handleStop);
}
