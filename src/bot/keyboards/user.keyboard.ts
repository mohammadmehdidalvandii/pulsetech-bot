import { InlineKeyboard, Keyboard } from 'grammy';
import { ALLOWED_DELIVERY_HOURS } from '../../types/index.js';

export const USER_BUTTONS = {
  PROFILE: '👤 پروفایل من',
  LATEST_NEWS: '📰 آخرین خبرنامه',
  DELIVERY_CHANNEL: '📬 کانال دریافت',
  CATEGORIES: '🗂 دسته‌بندی‌ها',
  DELIVERY_HOUR: '⏰ ساعت دریافت',
  REFERRAL: '🔗 دعوت از دوستان و کسب ستاره',
  STOP: '🔕 لغو اشتراک',
  START_AGAIN: '🔔 فعال‌سازی مجدد',
  HELP: '📌 راهنما',
  CONTACT_ADMIN: '💬 پشتیبانی',
} as const;

export type UserButtonLabel = (typeof USER_BUTTONS)[keyof typeof USER_BUTTONS];

export function buildUserKeyboard(isActive = true): Keyboard {
  const kb = new Keyboard()
    .text(USER_BUTTONS.PROFILE)
    .text(USER_BUTTONS.LATEST_NEWS)
    .row()
    .text(USER_BUTTONS.DELIVERY_CHANNEL)
    .text(USER_BUTTONS.CATEGORIES)
    .row()
    .text(USER_BUTTONS.DELIVERY_HOUR);

  if (isActive) {
    kb.text(USER_BUTTONS.STOP);
  } else {
    kb.text(USER_BUTTONS.START_AGAIN);
  }

  return kb
    .row()
    .text(USER_BUTTONS.REFERRAL)
    .row()
    .text(USER_BUTTONS.HELP)
    .text(USER_BUTTONS.CONTACT_ADMIN)
    .resized()
    .persistent();
}

export function buildDeliveryHourKeyboard(currentHour: number): InlineKeyboard {
  const kb = new InlineKeyboard();

  ALLOWED_DELIVERY_HOURS.forEach((hour, index) => {
    const formattedHour = `${String(hour).padStart(2, '0')}:00`;
    const isSelected = hour === currentHour;
    const label = isSelected ? `✅ ${formattedHour}` : `🕒 ${formattedHour}`;

    kb.text(label, `set_hour:${hour}`);

    if (index === 2 || index === 5) {
      kb.row();
    }
  });

  return kb;
}

export function buildProfileInlineKeyboard(): InlineKeyboard {
  return new InlineKeyboard().text('🔗 دریافت لینک دعوت و کسب ستاره', 'profile:referral_link');
}

export function buildReferralShareKeyboard(
  botUsername: string | undefined,
  referralCode: string,
): InlineKeyboard | undefined {
  if (!botUsername) {
    return undefined;
  }

  const referralUrl = `https://t.me/${botUsername}?start=ref_${referralCode}`;
  const shareText =
    'هر روز خلاصه مهم‌ترین اخبار برنامه‌نویسی، هوش مصنوعی و تکنولوژی رو از ۶۰ منبع معتبر تو تلگرام و ایمیل می‌گیرم. با لینک دعوت من عضو شو 👇';

  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(referralUrl)}&text=${encodeURIComponent(shareText)}`;

  return new InlineKeyboard().url('📤 ارسال بنر دعوت برای دوستان', shareUrl);
}

export function buildShareNewsletterKeyboard(botUsername?: string): InlineKeyboard | undefined {
  if (!botUsername) {
    return undefined;
  }

  const botUrl = `https://t.me/${botUsername}`;
  const shareText =
    'هر روز خلاصه مهم‌ترین اخبار برنامه‌نویسی، هوش مصنوعی و تکنولوژی رو از منابع معتبر تو تلگرام و ایمیل می‌گیرم. پیشنهاد می‌کنم عضو شی 👇';

  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(botUrl)}&text=${encodeURIComponent(shareText)}`;

  return new InlineKeyboard().url('📤 ارسال برای دوستان ', shareUrl);
}
