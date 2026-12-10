import { InlineKeyboard } from 'grammy';
import { findByTelegramId, updateSubscribedCategories } from '../../repositories/user.repo.js';
import { CATEGORY_KEYS } from '../../types/index.js';
import { USER_BUTTONS } from '../keyboards/user.keyboard.js';
export const CATEGORY_OPTIONS = [
    { key: 'ai', label: '🤖 مدل‌ها و اخبار AI' },
    { key: 'frontend', label: '🎨 فرانت‌اند و وب' },
    { key: 'backend', label: '⚙️ بک‌اند و دیتابیس' },
    { key: 'devops', label: '☁️ دواپس و کلود' },
    { key: 'security', label: '🛡️ امنیت سایبری' },
    { key: 'tools', label: '🛠️ ابزارهای توسعه' },
];
function isAllowedCategory(value) {
    return CATEGORY_KEYS.includes(value);
}
function normalizeCategories(rawCategories) {
    if (!rawCategories || rawCategories.length === 0) {
        return Array.from(CATEGORY_KEYS);
    }
    return Array.from(rawCategories);
}
function formatSelectedList(selectedKeys) {
    return CATEGORY_OPTIONS.filter((c) => selectedKeys.includes(c.key))
        .map((c) => `• ${c.label}`)
        .join('\n');
}
function buildCategoriesInlineKeyboard(selectedKeys) {
    const kb = new InlineKeyboard();
    for (const cat of CATEGORY_OPTIONS) {
        const isChecked = selectedKeys.includes(cat.key);
        kb.text(`${isChecked ? '✅' : '⬜'} ${cat.label}`, `cat_toggle:${cat.key}`).row();
    }
    kb.text('☑️ انتخاب همه', 'cat_all').text('✔️ ثبت و بستن', 'cat_done');
    return kb;
}
function buildCategoriesMessage(selectedKeys) {
    const activeCount = selectedKeys.length;
    const activeList = formatSelectedList(selectedKeys);
    return (`<b>🗂 تنظیم دسته‌بندی‌های خبرنامه</b>\n\n` +
        `دسته‌های انتخابی فعلی شما (<b>${activeCount} از ${CATEGORY_OPTIONS.length}</b>):\n` +
        `${activeList}\n\n` +
        `روی هر گزینه بزنید تا فعال یا غیرفعال شود:`);
}
function buildCategoriesConfirmationText(selectedKeys) {
    const activeList = formatSelectedList(selectedKeys);
    return (`✅ <b>دسته‌بندی‌های خبرنامه شما تغییر کرد</b>\n\n` +
        `وضعیت فعلی (<b>${selectedKeys.length} از ${CATEGORY_OPTIONS.length}</b>):\n` +
        `${activeList}\n\n` +
        `از این پس خبرنامه روزانه فقط شامل اخبار همین دسته‌بندی‌ها برایتان ارسال می‌شود.`);
}
export function registerCategoriesHandler(bot) {
    const openCategoriesMenu = async (ctx) => {
        if (!ctx.from) {
            return;
        }
        const user = await findByTelegramId(ctx.from.id);
        if (!user) {
            await ctx.reply('شما هنوز در ربات ثبت‌نام نکرده‌اید. لطفاً دستور /start را ارسال کنید.');
            return;
        }
        const selected = normalizeCategories(user.subscribed_categories);
        await ctx.reply(buildCategoriesMessage(selected), {
            parse_mode: 'HTML',
            reply_markup: buildCategoriesInlineKeyboard(selected),
        });
    };
    bot.command('categories', openCategoriesMenu);
    bot.hears(USER_BUTTONS.CATEGORIES, openCategoriesMenu);
    bot.on('callback_query:data', async (ctx, next) => {
        const data = ctx.callbackQuery.data;
        if (!data.startsWith('cat_')) {
            return next();
        }
        if (!ctx.from) {
            return;
        }
        const existingUser = await findByTelegramId(ctx.from.id);
        if (!existingUser) {
            await ctx.answerCallbackQuery({ text: 'حساب کاربری پیدا نشد.', show_alert: true });
            return;
        }
        const currentSelected = normalizeCategories(existingUser.subscribed_categories);
        // ۱. تغییر وضعیت یک دسته (Multi-Select Toggle)
        if (data.startsWith('cat_toggle:')) {
            const targetKey = data.replace('cat_toggle:', '');
            if (!isAllowedCategory(targetKey)) {
                await ctx.answerCallbackQuery({ text: 'دسته‌بندی نامعتبر است.', show_alert: true });
                return;
            }
            const targetOption = CATEGORY_OPTIONS.find((c) => c.key === targetKey);
            if (!targetOption) {
                await ctx.answerCallbackQuery({ text: 'دسته‌بندی نامعتبر است.', show_alert: true });
                return;
            }
            let nextSelected;
            let actionFeedback;
            if (currentSelected.includes(targetKey)) {
                if (currentSelected.length === 1) {
                    await ctx.answerCallbackQuery({
                        text: '⚠️ حداقل یک دسته‌بندی باید فعال بماند.',
                        show_alert: false,
                    });
                    return;
                }
                nextSelected = currentSelected.filter((k) => k !== targetKey);
                actionFeedback = `❌ «${targetOption.label}» حذف شد`;
            }
            else {
                nextSelected = [...currentSelected, targetKey];
                actionFeedback = `✅ «${targetOption.label}» اضافه شد`;
            }
            const updatedUser = await updateSubscribedCategories(ctx.from.id, nextSelected);
            const savedCategories = normalizeCategories(updatedUser?.subscribed_categories);
            await ctx.editMessageText(buildCategoriesMessage(savedCategories), {
                parse_mode: 'HTML',
                reply_markup: buildCategoriesInlineKeyboard(savedCategories),
            });
            await ctx.answerCallbackQuery({ text: actionFeedback });
            return;
        }
        // ۲. انتخاب همه با یک کلیک
        if (data === 'cat_all') {
            if (currentSelected.length === CATEGORY_KEYS.length) {
                await ctx.answerCallbackQuery({ text: 'همه دسته‌بندی‌ها از قبل فعال هستند ✅' });
                return;
            }
            const updatedUser = await updateSubscribedCategories(ctx.from.id, CATEGORY_KEYS);
            const savedCategories = normalizeCategories(updatedUser?.subscribed_categories);
            await ctx.editMessageText(buildCategoriesMessage(savedCategories), {
                parse_mode: 'HTML',
                reply_markup: buildCategoriesInlineKeyboard(savedCategories),
            });
            await ctx.answerCallbackQuery({ text: 'همه ۶ دسته‌بندی فعال شدند ✅' });
            return;
        }
        // ۳. ثبت و بستن منو + ارسال پیام تأیید تغییر در چت
        if (data === 'cat_done') {
            await ctx.editMessageText(`🗂 <b>منوی تنظیم دسته‌بندی‌ها بسته شد.</b>`, {
                parse_mode: 'HTML',
            });
            await ctx.answerCallbackQuery({ text: 'تنظیمات ثبت شد ✔️' });
            await ctx.reply(buildCategoriesConfirmationText(currentSelected), {
                parse_mode: 'HTML',
            });
            return;
        }
        return next();
    });
}
