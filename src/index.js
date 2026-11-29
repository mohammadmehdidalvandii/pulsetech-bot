import { env } from './config/env.js';
import { pool } from './config/db.js';
import { createBot } from './bot/bot.js';
import { startInternalApiServer } from './api/server.js';
import { startRetryWorker } from './workers/retry.worker.js';
import { initErrorNotifier, reportError, ErrorSeverity } from './services/error.service.js';

async function bootstrap() {
  await pool.query('SELECT 1');
  console.log('✅ Connected to PostgreSQL');

  const bot = createBot();
  initErrorNotifier(bot);

  const apiServer = startInternalApiServer(bot);
  const retryTimer = startRetryWorker(bot);

const publicCommands = [
    { command: 'start', description: '🚀 ثبت‌نام یا فعال‌سازی مجدد اشتراک' },
    { command: 'status', description: '📋 مشاهده وضعیت اشتراک' },
    { command: 'stop', description: '🔕 توقف دریافت خبرنامه' },
    { command: 'help', description: '❓ راهنمای استفاده از ربات' },
  ];

  await bot.api.setMyCommands(publicCommands);

  if (env.adminTelegramId) {
    await bot.api.setMyCommands(
      [
        ...publicCommands,
        { command: 'admin', description: '🛠 باز کردن پنل کیبورد مدیریت' },
        { command: 'stats', description: '📊 آمار کاربران و سلامت سیستم' },
        { command: 'preview', description: '👀 پیش‌نمایش خبرنامه (مثال: /preview 8)' },
        { command: 'broadcast', description: '📢 ارسال اطلاعیه همگانی' },
        { command: 'testerror', description: '🧪 تست سیستم گزارش خطا' },
      ],
      {
        scope: {
          type: 'chat',
          chat_id: Number(env.adminTelegramId),
        },
      }
    );
  }
  process.on('unhandledRejection', async (reason) => {
    await reportError({
      context: 'process.unhandledRejection',
      error: reason instanceof Error ? reason : new Error(String(reason)),
      severity: ErrorSeverity.CRITICAL,
    });
  });

  process.on('uncaughtException', async (err) => {
    await reportError({
      context: 'process.uncaughtException',
      error: err,
      severity: ErrorSeverity.CRITICAL,
    });
    process.exit(1);
  });

  const isWebhookMode = Boolean(env.webhook.url);

  const shutdown = async () => {
    console.log('\n🛑 Shutting down PulseTech Bot...');
    clearInterval(retryTimer);
    apiServer.close();
    if (!isWebhookMode) {
      await bot.stop();
    }
    await pool.end();
    process.exit(0);
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  if (isWebhookMode) {
    const fullWebhookUrl = `${env.webhook.url.replace(/\/$/, '')}/webhook`;
    await bot.api.setWebhook(fullWebhookUrl, {
      secret_token: env.webhook.secret || undefined,
      drop_pending_updates: false,
    });
    const me = await bot.api.getMe();
    console.log(`🚀 PulseTech Bot (@${me.username}) running in WEBHOOK mode -> ${fullWebhookUrl}`);
  } else {
    await bot.start({
      onStart: (botInfo) => {
        console.log(`🚀 PulseTech Bot (@${botInfo.username}) is running in POLLING mode...`);
      },
    });
  }
}

bootstrap().catch((err) => {
  console.error('❌ Fatal startup error:', err.message);
  process.exit(1);
});