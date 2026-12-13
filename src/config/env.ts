import dotenv from 'dotenv';
import { envSchema } from '../schemas/env.schema.js';

dotenv.config();

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const data = parsed.data;

export const env = {
  nodeEnv: data.NODE_ENV,
  botToken: data.BOT_TOKEN,
  telegramApiRoot: data.TELEGRAM_API_ROOT,
  telegramProxyUrl: data.TELEGRAM_PROXY_URL,
  adminTelegramId: data.ADMIN_TELEGRAM_ID,
  webhook: {
    url: data.WEBHOOK_URL,
    secret: data.WEBHOOK_SECRET,
  },
  emailWebhook: {
    url: data.N8N_EMAIL_WEBHOOK_URL,
    secret: data.N8N_EMAIL_WEBHOOK_SECRET,
  },
  summaryWebhook: {
    url: data.N8N_SUMMARY_WEBHOOK_URL,
    secret: data.N8N_SUMMARY_WEBHOOK_SECRET,
  },
  db: {
    host: data.DB_HOST,
    port: data.DB_PORT,
    database: data.POSTGRES_DB,
    user: data.POSTGRES_USER,
    password: data.POSTGRES_PASSWORD,
  },
  api: {
    port: data.INTERNAL_API_PORT,
    key: data.INTERNAL_API_KEY,
  },
} as const;
