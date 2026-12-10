import { Keyboard } from 'grammy';
export const ADMIN_BUTTONS = {
    STATS: '📊 آمار سیستم',
    PREVIEW: '👀 پیش‌نمایش خبرنامه',
    BROADCAST: '📢 ارسال همگانی',
    TEST_ERROR: '🧪 تست خطای سیستم',
    SWITCH_TO_USER: '👤 منوی کاربر',
    CLOSE: '❌ بستن پنل ادمین',
};
export function buildAdminKeyboard() {
    return new Keyboard()
        .text(ADMIN_BUTTONS.STATS)
        .text(ADMIN_BUTTONS.PREVIEW)
        .row()
        .text(ADMIN_BUTTONS.BROADCAST)
        .text(ADMIN_BUTTONS.TEST_ERROR)
        .row()
        .text(ADMIN_BUTTONS.SWITCH_TO_USER)
        .text(ADMIN_BUTTONS.CLOSE)
        .resized()
        .persistent();
}
