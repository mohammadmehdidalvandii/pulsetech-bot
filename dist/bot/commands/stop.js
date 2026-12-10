import { logEvent } from '../../repositories/event.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import { buildUserKeyboard, USER_BUTTONS } from '../keyboards/user.keyboard.js';
import { MESSAGES } from '../messages.js';
function getErrorMessage(err) {
    return err instanceof Error ? err.message : String(err);
}
export function registerStopCommand(bot, pendingRegistrations) {
    async function handleStop(ctx) {
        if (!ctx.from) {
            return;
        }
        const telegramId = ctx.from.id;
        pendingRegistrations.delete(telegramId);
        try {
            const user = await userRepo.findByTelegramId(telegramId);
            if (!user) {
                await ctx.reply(MESSAGES.STATUS_NOT_FOUND, {
                    parse_mode: 'HTML',
                    reply_markup: { remove_keyboard: true },
                });
                return;
            }
            if (user.status === 'unsubscribed') {
                await ctx.reply(MESSAGES.ALREADY_UNSUBSCRIBED, {
                    parse_mode: 'HTML',
                    reply_markup: buildUserKeyboard(false),
                });
                return;
            }
            await userRepo.updateStatus(user.id, 'unsubscribed');
            await logEvent('subscription_stopped', {
                user_id: user.id,
                telegram_id: telegramId,
            });
            await ctx.reply(MESSAGES.UNSUBSCRIBED, {
                parse_mode: 'HTML',
                reply_markup: buildUserKeyboard(false),
            });
        }
        catch (err) {
            const message = getErrorMessage(err);
            console.error('❌ Error in /stop:', message);
            await logEvent('db_error', { command: '/stop', error: message });
            await ctx.reply('⚠️ خطایی در لغو اشتراک رخ داد. لطفاً دوباره تلاش کنید.');
        }
    }
    bot.command('stop', handleStop);
    bot.hears(USER_BUTTONS.STOP, handleStop);
}
