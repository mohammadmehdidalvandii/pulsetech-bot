import type { User, UserStatus } from '../types/index.js';

export function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export const MESSAGES = {
  WELCOME_NEW: `سلام! به ربات خبری <b>PulseTech</b> خوش آمدید 👋

ما هر روز مهم‌ترین اخبار دنیای برنامه‌نویسی، هوش مصنوعی و تکنولوژی را به صورت خلاصه و دسته‌بندی‌شده از طریق ربات و ایمیل برای شما ارسال می‌کنیم (امکان انتخاب ساعت ارسال دلخواه نیز در منوی ربات وجود دارد).

برای شروع ثبت‌نام، لطفاً <b>آدرس ایمیل</b> خود را وارد کنید:`,

  INVALID_EMAIL: `❌ فرمت ایمیل واردشده معتبر نیست.

لطفاً یک آدرس ایمیل صحیح وارد کنید (مثال: <code>ali@example.com</code>):`,

  EMAIL_ALREADY_EXISTS: `⚠️ این آدرس ایمیل قبلاً برای حساب دیگری ثبت شده است.

لطفاً یک آدرس ایمیل دیگر وارد کنید:`,

  CONSENT_DECLINED: `❌ ثبت‌نام شما تکمیل نشد، زیرا با شرایط دریافت خبرنامه موافقت نکردید.

هر زمان که مایل بودید، می‌توانید با ارسال دستور /start دوباره ثبت‌نام کنید.`,

  REGISTRATION_SUCCESS_NO_NEWS: `✅ ثبت‌نام شما در <b>PulseTech</b> با موفقیت تکمیل شد!

در حال حاضر خبرنامه قبلی در سیستم وجود ندارد. از این پس، خبرنامه‌های روزانه رأس ساعت ۰۹:۰۰ صبح به وقت تهران ارسال خواهند شد (از طریق دکمه <b>«⏰ ساعت دریافت»</b> می‌توانید این زمان را تغییر دهید).`,

  REGISTRATION_SUCCESS_WITH_NEWS: `✅ ثبت‌نام شما در <b>PulseTech</b> با موفقیت تکمیل شد!

در ادامه، آخرین خبرنامه منتشرشده برای شما ارسال می‌شود:`,

  ALREADY_ACTIVE: `✅ اشتراک شما در <b>PulseTech</b> هم‌اکنون فعال است و خبرنامه‌های روزانه را دریافت می‌کنید.

از دکمه‌های منوی پایین صفحه برای مدیریت اشتراک خود استفاده کنید.`,

  UNSUBSCRIBED: `🔕 اشتراک شما در <b>PulseTech</b> غیرفعال شد و دیگر خبرنامه روزانه دریافت نخواهید کرد.

اطلاعات شما محفوظ است و هر زمان که بخواهید می‌توانید با دکمه <b>«🔔 فعال‌سازی مجدد»</b> یا دستور /start دوباره اشتراک خود را فعال کنید.`,

  ALREADY_UNSUBSCRIBED: `ℹ️ اشتراک شما هم‌اکنون غیرفعال است.

برای فعال‌سازی مجدد روی دکمه <b>«🔔 فعال‌سازی مجدد»</b> در منوی پایین بزنید یا دستور /start را ارسال کنید.`,

  REACTIVATED: `🎉 خوش برگشتید! اشتراک شما در <b>PulseTech</b> دوباره فعال شد.

از این پس خبرنامه‌های روزانه طبق ساعت انتخابی شما برایتان ارسال خواهند شد.`,

  HELP: `راهنمای استفاده از ربات خبری <b>PulseTech</b> 📌

از دکمه‌های منوی پایین صفحه استفاده کنید:
- 👤 <b>پروفایل من</b> — مشاهده وضعیت اشتراک، موجودی ستاره‌ها، سهمیه خلاصه هوشمند و لینک دعوت
- 📰 <b>آخرین خبرنامه</b> — دریافت مجدد آخرین خبرنامه منتشرشده
- 📬 <b>کانال دریافت</b> — انتخاب نحوه دریافت خبرنامه (تلگرام، ایمیل یا هر دو)
- 🗂 <b>دسته‌بندی‌ها</b> — انتخاب موضوعات مورد علاقه
- ⏰ <b>ساعت دریافت</b> — تنظیم ساعت ارسال روزانه خبرنامه (به وقت تهران)
- 🔕 <b>لغو اشتراک</b> — توقف دریافت خبرنامه‌های روزانه
- 🔔 <b>فعال‌سازی مجدد</b> — شروع دوباره دریافت خبرنامه‌ها
- 💬 <b>پشتیبانی</b> — ارتباط مستقیم با پشتیبانی و پیشنهاد منابع خبری جدید
- 📌 <b>راهنما</b> — نمایش این راهنما

<b>ویژگی‌های نسخه جدید:</b>
- پوشش ۶۰ منبع معتبر بین‌المللی در حوزه‌های هوش مصنوعی، فرانت‌اند، بک‌اند، دواپس، امنیت و ابزارها
- ارسال روزانه اخبار تخصصی و پالایش‌شده بدون مطالب تکراری یا تبلیغاتی

<b>پیشنهاد منبع جدید 💡</b>
اگر وبلاگ فنی یا فید RSS خاصی می‌شناسید که جای آن در منابع پالس‌تک خالی است، از طریق دکمه <b>«💬 پشتیبانی»</b> نام یا لینک آن را ارسال کنید تا بررسی و اضافه شود.`,

  STATUS_NOT_FOUND: `ℹ️ شما هنوز در <b>PulseTech</b> ثبت‌نام نکرده‌اید.

برای شروع ثبت‌نام دستور /start را ارسال کنید.`,
} as const;

export function getConsentMessage(email: string): string {
  return `📧 ایمیل شما: <code>${email}</code>

برای تکمیل ثبت‌نام، لطفاً موافقت صریح خود را با موارد زیر اعلام کنید:
۱. ذخیره‌سازی آدرس ایمیل شما در پایگاه داده <b>PulseTech</b>
۲. دریافت روزانه اخبار تکنولوژی و برنامه‌نویسی از طریق ربات تلگرام و ایمیل

آیا با موارد بالا موافق هستید؟`;
}

export function getDeliveryHourMenuMessage(currentHour: number): string {
  return `⏰ <b>تنظیم ساعت دریافت خبرنامه</b>

ساعت فعلی شما: <b>${formatHourLabel(currentHour)}</b> (به وقت تهران)

لطفاً ساعت مورد نظر خود را برای دریافت روزانه خبرنامه انتخاب کنید:`;
}

export function getDeliveryHourUpdatedMessage(newHour: number): string {
  return `✅ ساعت دریافت خبرنامه روزانه شما به <b>${formatHourLabel(newHour)}</b> (به وقت تهران) تغییر یافت.`;
}

function isSameUtcDate(dateVal: Date | string | null): boolean {
  if (!dateVal) {
    return false;
  }
  const parsed = dateVal instanceof Date ? dateVal : new Date(dateVal);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  return parsed.toISOString().slice(0, 10) === todayIso;
}

export function formatProfileMessage(user: User): string {
  const statusMap: Record<UserStatus, string> = {
    active: '🟢 فعال',
    unsubscribed: '🔴 لغو اشتراک‌شده',
    blocked: '⛔ مسدودشده',
  };

  const statusLabel = statusMap[user.status] ?? user.status;
  const emailLabel = user.email ?? 'ثبت نشده';
  const hourLabel = formatHourLabel(user.preferred_hour ?? 9);

  const dailyLimit = user.summary_daily_limit ?? 1;
  const usedToday = isSameUtcDate(user.summary_last_reset) ? (user.summary_used_today ?? 0) : 0;
  const remainingToday = Math.max(0, dailyLimit - usedToday);

  return `👤 <b>پروفایل من در PulseTech</b>

- وضعیت اشتراک: ${statusLabel}
- ایمیل ثبت‌شده: <code>${emailLabel}</code>
- زمان ارسال روزانه: ساعت <b>${hourLabel}</b> (به وقت تهران)
- خبرنامه‌های دریافتی: <b>${user.newsletters_received}</b> عدد

✨ <b>امتیازها و سهمیه تحلیل هوشمند:</b>
- سهمیه رایگان امروز: <b>${remainingToday}</b> از <b>${dailyLimit}</b> تحلیل عمیق
- موجودی ستاره‌ها: <b>${user.stars_balance} ⭐</b>
- دعوت‌های موفق: <b>${user.total_referrals}</b> نفر

💡 <i>با دعوت هر دوست به PulseTech، ۱ ستاره ⭐ دریافت می‌کنید و می‌توانید تحلیل عمیق اخبار بیشتری را بخوانید.</i>`;
}

export function formatReferralInviteMessage(
  botUsername: string | undefined,
  referralCode: string,
): string {
  const link = botUsername
    ? `https://t.me/${botUsername}?start=ref_${referralCode}`
    : `کد دعوت: <code>${referralCode}</code>`;

  return `🔗 <b>لینک دعوت اختصاصی شما</b>

هر دوستی که از طریق لینک زیر در <b>PulseTech</b> ثبت‌نام کند، <b>۱ ستاره ⭐</b> به حساب شما اضافه می‌شود:

<code>${link}</code>

👇 می‌توانید همین پیام یا بنر زیر را برای دوستان و همکاران خود فوروارد کنید:

──────────────
🚀 <b>PulseTech | خلاصه روزانه اخبار برنامه‌نویسی و AI</b>
هر روز گزیده مهم‌ترین اخبار تکنولوژی از ۶۰ منبع معتبر بین‌المللی رو مستقیم تو تلگرام یا ایمیل بگیر.
عضویت رایگان از طریق لینک زیر:
${link}`;
}

export function formatReferralRewardNotification(newStarsBalance: number): string {
  return `🎉 <b>تبریک! یک کاربر جدید با لینک دعوت شما عضو PulseTech شد.</b>

+۱ ستاره ⭐ به حساب شما اضافه شد.
موجودی فعلی ستاره‌های شما: <b>${newStarsBalance} ⭐</b>`;
}
