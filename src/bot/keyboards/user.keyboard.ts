import { InlineKeyboard, Keyboard } from 'grammy';

export const USER_BUTTONS = {
  STATUS: '📊 وضعیت اشتراک',
  LATEST_NEWS: '📰 آخرین خبرنامه',
  DELIVERY_CHANNEL: '📬 کانال دریافت',
  CATEGORIES: '🗂 دسته‌بندی‌ها',
  STOP: '🔕 لغو اشتراک',
  START_AGAIN: '🔔 فعال‌سازی مجدد',
  HELP: '📌 راهنما',
  CONTACT_ADMIN: '💬 پشتیبانی',
} as const;

export type UserButtonLabel = (typeof USER_BUTTONS)[keyof typeof USER_BUTTONS];

export function buildUserKeyboard(isActive = true): Keyboard {
  const kb = new Keyboard()
    .text(USER_BUTTONS.STATUS)
    .text(USER_BUTTONS.LATEST_NEWS)
    .row()
    .text(USER_BUTTONS.DELIVERY_CHANNEL)
    .text(USER_BUTTONS.CATEGORIES)
    .row();

  if (isActive) {
    kb.text(USER_BUTTONS.STOP);
  } else {
    kb.text(USER_BUTTONS.START_AGAIN);
  }

  return kb.text(USER_BUTTONS.HELP).row().text(USER_BUTTONS.CONTACT_ADMIN).resized().persistent();
}

export function buildShareNewsletterKeyboard(botUsername?: string): InlineKeyboard | undefined {
  if (!botUsername) {
    return undefined;
  }

  const botUrl = `https://t.me/${botUsername}`;
  const shareText =
    'هر روز صبح رأس ساعت ۹، خلاصه مهم‌ترین اخبار برنامه‌نویسی، هوش مصنوعی و تکنولوژی رو از ۶۰ منبع معتبر تو تلگرام و ایمیل می‌گیرم. پیشنهاد می‌کنم عضو شی 👇';

  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(botUrl)}&text=${encodeURIComponent(shareText)}`;

  return new InlineKeyboard().url('📤 ارسال برای دوستان ', shareUrl);
}
