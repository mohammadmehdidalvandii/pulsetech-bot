import { type Context, InlineKeyboard } from 'grammy';
import * as newsletterRepo from '../../repositories/newsletter.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import { buildTelegramMessages, filterNewsletterForUser } from '../../services/splitter.service.js';
import { ALLOWED_DELIVERY_HOURS, type Newsletter } from '../../types/index.js';
import { sleep } from '../../utils/time.js';

function getCurrentTehranHour(): number {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tehran',
    hour: 'numeric',
    hour12: false,
  }).format(new Date());

  const parsed = Number(hourStr);
  return parsed === 24 ? 0 : parsed;
}

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function isSentToday(lastSentDate: Date | string | null | undefined): boolean {
  if (!lastSentDate) return false;
  const normalized =
    lastSentDate instanceof Date
      ? lastSentDate.toISOString().slice(0, 10)
      : String(lastSentDate).slice(0, 10);
  return normalized >= getTodayDateString();
}

export async function promptAdminScheduleTestHour(ctx: Context): Promise<void> {
  const keyboard = new InlineKeyboard();

  ALLOWED_DELIVERY_HOURS.forEach((hour, index) => {
    const label = `🕒 ${String(hour).padStart(2, '0')}:00`;
    keyboard.text(label, `admin_test_schedule:${hour}`);

    if ((index + 1) % 3 === 0) {
      keyboard.row();
    }
  });

  keyboard.row().text('⏱ ساعت فعلی تهران', 'admin_test_schedule:now');

  await ctx.reply(
    '🎯 <b>کدام ساعت را می‌خواهید تست کنید؟</b>\nیکی از بازه‌های زیر را انتخاب کنید:',
    {
      parse_mode: 'HTML',
      reply_markup: keyboard,
    },
  );
}

export async function handleAdminScheduleTest(ctx: Context, targetHour?: number): Promise<void> {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const tehranHour = getCurrentTehranHour();
  const checkHour = targetHour ?? tehranHour;

  const [todayNewsletter, latestNewsletter, activeUsers, adminUser] = await Promise.all([
    newsletterRepo.findLatestToday(),
    newsletterRepo.findLatest(),
    userRepo.findAllActive(),
    userRepo.findByTelegramId(telegramId),
  ]);

  const hourStatsLines = ALLOWED_DELIVERY_HOURS.map((hour) => {
    const usersInHour = activeUsers.filter((u) => (u.preferred_hour ?? 9) === hour);
    const pendingInHour = usersInHour.filter((u) => !isSentToday(u.last_sent_date));
    const marker = hour === checkHour ? ' 👈' : '';
    return `• ساعت <b>${String(hour).padStart(2, '0')}:00</b> → کل: <b>${usersInHour.length}</b> | در صف امروز: <b>${pendingInHour.length}</b>${marker}`;
  });

  const newsletterStatus = todayNewsletter
    ? `✅ خبرنامه امروز موجود است (ID: <code>${todayNewsletter.id}</code> | ${todayNewsletter.items_count} خبر)`
    : latestNewsletter
      ? `⚠️ خبرنامه امروز هنوز ساخته نشده (آخرین خبرنامه: ID <code>${latestNewsletter.id}</code>)`
      : '❌ هیچ خبرنامه‌ای در دیتابیس ثبت نشده است';

  const adminHourInfo = adminUser
    ? `ساعت انتخابی شما: <b>${String(adminUser.preferred_hour ?? 9).padStart(2, '0')}:00</b> | وضعیت امروز: <b>${isSentToday(adminUser.last_sent_date) ? 'ارسال شده' : 'در انتظار ارسال'}</b>`
    : '⚠️ حساب کاربری برای ادمین ثبت نشده (ابتدا /start بزنید)';

  const report = [
    '🧪 <b>گزارش تست سیستم زمان‌بندی (Dry-Run)</b>',
    '',
    `🕒 ساعت فعلی تهران: <b>${String(tehranHour).padStart(2, '0')}:00</b>`,
    `🎯 ساعت مورد بررسی: <b>${String(checkHour).padStart(2, '0')}:00</b>`,
    `📰 وضعیت خبرنامه: ${newsletterStatus}`,
    `👤 وضعیت ادمین: ${adminHourInfo}`,
    '',
    '📊 <b>توزیع کاربران فعال بر اساس ساعت:</b>',
    ...hourStatsLines,
    '',
    '<i>در حال ارسال یک نمونه آزمایشی فقط به تلگرام شما (بدون تغییر دیتابیس)...</i>',
  ].join('\n');

  await ctx.reply(report, { parse_mode: 'HTML' });

  const sourceNewsletter: Newsletter = todayNewsletter ??
    latestNewsletter ?? {
      id: 0,
      title: 'خبرنامه آزمایشی سیستم زمان‌بندی',
      items_count: 1,
      created_at: new Date(),
      content_blocks: [
        '🤖 <b>AI</b>\n<b>تست سلامت موتور ارسال زمان‌بندی</b>\nاین پیام صرفاً جهت اطمینان از عملکرد صحیح فیلتر دسته‌بندی و ارسال در سرور برای ادمین فرستاده شده است.',
      ],
    };

  const categories = adminUser?.subscribed_categories ?? [
    'ai',
    'backend',
    'frontend',
    'devops',
    'security',
  ];
  const filtered = filterNewsletterForUser(sourceNewsletter, categories);
  const messages = buildTelegramMessages(filtered);

  if (messages.length === 0) {
    await ctx.reply('⚠️ خبرنامه هیچ آیتمی مطابق با دسته‌بندی‌های شما نداشت.');
    return;
  }

  for (const [index, msg] of messages.entries()) {
    if (index > 0) await sleep(400);
    await ctx.reply(
      `🧪 <b>[تست ادمین - ساعت ${String(checkHour).padStart(2, '0')}:00]</b>\n\n${msg}`,
      {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      },
    );
  }
}
