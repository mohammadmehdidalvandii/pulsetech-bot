import * as userRepo from '../../repositories/user.repo.js';
import { ADMIN_BUTTONS, buildAdminKeyboard } from '../keyboards/admin.keyboard.js';
import { buildUserKeyboard } from '../keyboards/user.keyboard.js';
import { sendNewsletterPreview } from './preview.js';
import { isAdmin, sendStatsReport } from './stats.js';
import { triggerAdminTestError } from './testError.js';
export function registerAdminPanel(bot) {
    bot.command('admin', async (ctx) => {
        if (!isAdmin(ctx)) {
            return;
        }
        await ctx.reply('🛠 <b>پنل مدیریت PulseTech</b>\nیکی از گزینه‌های زیر را انتخاب کنید:', {
            parse_mode: 'HTML',
            reply_markup: buildAdminKeyboard(),
        });
    });
    bot.hears(ADMIN_BUTTONS.STATS, async (ctx) => {
        if (!isAdmin(ctx)) {
            return;
        }
        await sendStatsReport(ctx);
    });
    bot.hears(ADMIN_BUTTONS.PREVIEW, async (ctx) => {
        if (!isAdmin(ctx)) {
            return;
        }
        await sendNewsletterPreview(ctx);
    });
    bot.hears(ADMIN_BUTTONS.BROADCAST, async (ctx) => {
        if (!isAdmin(ctx)) {
            return;
        }
        await ctx.reply('📢 <b>راهنمای ارسال پیام همگانی:</b>\n\n' +
            'متن خود را بعد از دستور <code>/broadcast</code> بنویسید و ارسال کنید:\n' +
            '<code>/broadcast سلام به همه همراهان پالس‌تک!</code>', { parse_mode: 'HTML' });
    });
    bot.hears(ADMIN_BUTTONS.TEST_ERROR, async (ctx) => {
        if (!isAdmin(ctx)) {
            return;
        }
        await triggerAdminTestError(ctx);
    });
    bot.hears(ADMIN_BUTTONS.CLOSE, async (ctx) => {
        if (!isAdmin(ctx)) {
            return;
        }
        await ctx.reply('✅ پنل مدیریت بسته شد. برای بازگشت به پنل مدیریت /admin را بزنید.', {
            reply_markup: { remove_keyboard: true },
        });
    });
    bot.hears(ADMIN_BUTTONS.SWITCH_TO_USER, async (ctx) => {
        if (!isAdmin(ctx) || !ctx.from) {
            return;
        }
        const user = await userRepo.findByTelegramId(ctx.from.id).catch(() => null);
        await ctx.reply('👤 منوی کاربر فعال شد. برای بازگشت به پنل مدیریت /admin را بزنید.', {
            reply_markup: buildUserKeyboard(user ? user.status === 'active' : true),
        });
    });
}
