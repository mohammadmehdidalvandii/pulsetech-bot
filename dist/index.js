import { startInternalApiServer } from './api/server.js';
import { createBot } from './bot/bot.js';
import { pool } from './config/db.js';
import { env } from './config/env.js';
import { ErrorSeverity, initErrorNotifier, reportError } from './services/error.service.js';
import { startRetryWorker } from './workers/retry.worker.js';
function getErrorMessage(err) {
    return err instanceof Error ? err.message : String(err);
}
async function bootstrap() {
    await pool.query('SELECT 1');
    console.log('✅ Connected to PostgreSQL');
    const bot = createBot();
    initErrorNotifier(bot);
    const apiServer = startInternalApiServer(bot);
    const retryTimer = startRetryWorker(bot);
    const publicCommands = [
        { command: 'start', description: '🚀 ثبت‌نام یا فعال‌سازی مجدد اشتراک' },
    ];
    await bot.api.setMyCommands(publicCommands);
    if (env.adminTelegramId) {
        await bot.api.setMyCommands([...publicCommands, { command: 'admin', description: '🛠 باز کردن پنل کیبورد مدیریت' }], {
            scope: {
                type: 'chat',
                chat_id: Number(env.adminTelegramId),
            },
        });
    }
    process.on('unhandledRejection', (reason) => {
        void reportError({
            context: 'process.unhandledRejection',
            error: reason instanceof Error ? reason : new Error(String(reason)),
            severity: ErrorSeverity.CRITICAL,
        });
    });
    process.on('uncaughtException', (err) => {
        void reportError({
            context: 'process.uncaughtException',
            error: err,
            severity: ErrorSeverity.CRITICAL,
        }).finally(() => {
            process.exit(1);
        });
    });
    const webhookUrl = env.webhook.url;
    let isShuttingDown = false;
    const shutdown = async () => {
        if (isShuttingDown) {
            return;
        }
        isShuttingDown = true;
        console.log('\n🛑 Shutting down PulseTech Bot...');
        clearInterval(retryTimer);
        apiServer.close();
        if (!webhookUrl) {
            await bot.stop();
        }
        await pool.end();
        process.exit(0);
    };
    process.once('SIGINT', () => {
        void shutdown();
    });
    process.once('SIGTERM', () => {
        void shutdown();
    });
    if (webhookUrl) {
        const fullWebhookUrl = `${webhookUrl.replace(/\/$/, '')}/webhook`;
        await bot.api.setWebhook(fullWebhookUrl, {
            secret_token: env.webhook.secret || undefined,
            drop_pending_updates: false,
        });
        const me = await bot.api.getMe();
        console.log(`🚀 PulseTech Bot (@${me.username}) running in WEBHOOK mode -> ${fullWebhookUrl}`);
    }
    else {
        await bot.start({
            onStart: (botInfo) => {
                console.log(`🚀 PulseTech Bot (@${botInfo.username}) is running in POLLING mode...`);
            },
        });
    }
}
bootstrap().catch((err) => {
    console.error('❌ Fatal startup error:', getErrorMessage(err));
    process.exit(1);
});
