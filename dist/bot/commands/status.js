import * as userRepo from '../../repositories/user.repo.js';
import { logEvent } from '../../repositories/event.repo.js';
import { MESSAGES, formatStatusMessage } from '../messages.js';
import { USER_BUTTONS, buildUserKeyboard } from '../keyboards/user.keyboard.js';
export function registerStatusCommand(bot) {
    async function handleStatus(ctx) {
        try {
            const user = await userRepo.findByTelegramId(ctx.from.id);
            if (!user) {
                return ctx.reply(MESSAGES.STATUS_NOT_FOUND, {
                    parse_mode: 'HTML',
                    reply_markup: { remove_keyboard: true },
                });
            }
            return ctx.reply(formatStatusMessage(user), {
                parse_mode: 'HTML',
                reply_markup: buildUserKeyboard(user.status === 'active'),
            });
        }
        catch (err) {
            console.error('❌ Error in /status:', err.message);
            await logEvent('db_error', { command: '/status', error: err.message });
            return ctx.reply('⚠️ خطایی در دریافت وضعیت رخ داد. لطفاً دوباره تلاش کنید.');
        }
    }
    bot.hears(USER_BUTTONS.STATUS, handleStatus);
}
