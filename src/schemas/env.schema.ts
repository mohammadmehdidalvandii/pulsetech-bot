import { z } from 'zod';

const optionalNonEmpty = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null));

const optionalUrl = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || z.string().url().safeParse(val).success, {
    message: 'Must be a valid URL',
  });

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  BOT_TOKEN: z.string().min(1, 'BOT_TOKEN is required'),
  TELEGRAM_API_ROOT: z.string().url().default('https://api.telegram.org'),
  TELEGRAM_PROXY_URL: optionalUrl,
  ADMIN_TELEGRAM_ID: optionalNonEmpty,

  WEBHOOK_URL: optionalUrl,
  WEBHOOK_SECRET: optionalNonEmpty,

  N8N_EMAIL_WEBHOOK_URL: optionalUrl,
  N8N_EMAIL_WEBHOOK_SECRET: optionalNonEmpty,

  N8N_SUMMARY_WEBHOOK_URL: optionalUrl,
  N8N_SUMMARY_WEBHOOK_SECRET: optionalNonEmpty,

  DB_HOST: z.string().min(1, 'DB_HOST is required'),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  POSTGRES_DB: z.string().min(1, 'POSTGRES_DB is required'),
  POSTGRES_USER: z.string().min(1, 'POSTGRES_USER is required'),
  POSTGRES_PASSWORD: z.string().min(1, 'POSTGRES_PASSWORD is required'),

  INTERNAL_API_PORT: z.coerce.number().int().positive().default(3000),
  INTERNAL_API_KEY: z.string().min(8, 'INTERNAL_API_KEY must be at least 8 characters'),
});

export type EnvInput = z.infer<typeof envSchema>;
