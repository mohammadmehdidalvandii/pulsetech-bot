import { randomBytes } from 'node:crypto';
import { queryMany, queryOne, withTransaction } from '../db/query.js';
import { createAppError, validationError } from '../errors/AppError.js';
import {
  ALLOWED_DELIVERY_HOURS,
  CATEGORY_KEYS,
  type CategoryKey,
  type DeliveryChannel,
  type PreferredHour,
  type User,
  type UserStatus,
} from '../types/index.js';

export const ALLOWED_CATEGORIES: readonly CategoryKey[] = CATEGORY_KEYS;
const ALLOWED_CHANNELS: readonly DeliveryChannel[] = ['telegram', 'email', 'both'];

const USER_SELECT_COLUMNS = `
  id, telegram_id, username, email, status, delivery_channel,
  subscribed_categories, preferred_hour, last_sent_date,
  summary_daily_limit, summary_used_today, summary_last_reset,
  referral_code, referred_by, stars_balance, total_referrals,
  newsletters_received, consent_given, consent_at, created_at, updated_at
`;

export interface CreateUserInput {
  telegramId: string | number;
  username?: string | null;
  email: string;
  deliveryChannel?: DeliveryChannel;
  preferredHour?: PreferredHour;
  referredBy?: string | number | null;
}

export type ActiveUser = Pick<
  User,
  | 'id'
  | 'telegram_id'
  | 'username'
  | 'email'
  | 'delivery_channel'
  | 'subscribed_categories'
  | 'preferred_hour'
  | 'last_sent_date'
>;

export interface ReferralRewardResult {
  applied: boolean;
  inviterTelegramId?: string;
  inviterStarsBalance?: number;
}

export interface SummaryCreditResult {
  allowed: boolean;
  source: 'daily' | 'star' | 'none';
  remainingDaily: number;
  starsBalance: number;
}

function generateReferralCode(): string {
  return `PT${randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function findById(id: number): Promise<User | null> {
  return queryOne<User>(`SELECT ${USER_SELECT_COLUMNS} FROM users WHERE id = $1`, [id]);
}

export async function findByTelegramId(telegramId: string | number): Promise<User | null> {
  return queryOne<User>(`SELECT ${USER_SELECT_COLUMNS} FROM users WHERE telegram_id = $1`, [
    String(telegramId),
  ]);
}

export async function findByReferralCode(referralCode: string): Promise<User | null> {
  return queryOne<User>(
    `SELECT ${USER_SELECT_COLUMNS} FROM users WHERE UPPER(referral_code) = UPPER($1)`,
    [referralCode.trim()],
  );
}

export async function existsByEmail(email: string): Promise<boolean> {
  const row = await queryOne<{ id: number }>(
    'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
    [email],
  );
  return row !== null;
}

export async function createUser(input: CreateUserInput): Promise<User> {
  const {
    telegramId,
    username = null,
    email,
    deliveryChannel = 'telegram',
    preferredHour = 9,
    referredBy = null,
  } = input;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const referralCode = generateReferralCode();
    try {
      const user = await queryOne<User>(
        `INSERT INTO users (
           telegram_id, username, email, status, delivery_channel,
           preferred_hour, referral_code, referred_by, consent_given, consent_at
         )
         VALUES ($1, $2, LOWER($3), 'active', $4, $5, $6, $7, TRUE, NOW())
         RETURNING ${USER_SELECT_COLUMNS}`,
        [
          String(telegramId),
          username,
          email,
          deliveryChannel,
          preferredHour,
          referralCode,
          referredBy !== null ? String(referredBy) : null,
        ],
      );

      if (user) {
        return user;
      }
    } catch (err) {
      if (attempt === 4) {
        throw err;
      }
    }
  }

  throw createAppError('Failed to create user record with unique referral code', {
    statusCode: 500,
    code: 'DATABASE_ERROR',
  });
}

export async function applyReferral(
  inviteeTelegramId: string | number,
  referralCode: string,
): Promise<ReferralRewardResult> {
  const cleanCode = referralCode.trim().toUpperCase();
  if (!cleanCode) {
    return { applied: false };
  }

  return withTransaction<ReferralRewardResult>(async (client) => {
    const inviterRes = await client.query<{ telegram_id: string }>(
      'SELECT telegram_id FROM users WHERE UPPER(referral_code) = $1 FOR UPDATE',
      [cleanCode],
    );
    const inviter = inviterRes.rows[0];
    if (!inviter) {
      return { applied: false };
    }

    const inviteeIdStr = String(inviteeTelegramId);
    if (inviter.telegram_id === inviteeIdStr) {
      return { applied: false };
    }

    const inviteeRes = await client.query<{ referred_by: string | null }>(
      'SELECT referred_by FROM users WHERE telegram_id = $1 FOR UPDATE',
      [inviteeIdStr],
    );
    const invitee = inviteeRes.rows[0];
    if (!invitee || invitee.referred_by !== null) {
      return { applied: false };
    }

    const insertRes = await client.query(
      `INSERT INTO referrals (inviter_telegram_id, invitee_telegram_id)
       VALUES ($1, $2)
       ON CONFLICT (invitee_telegram_id) DO NOTHING
       RETURNING id`,
      [inviter.telegram_id, inviteeIdStr],
    );

    if (insertRes.rowCount === 0) {
      return { applied: false };
    }

    await client.query(
      'UPDATE users SET referred_by = $1, updated_at = NOW() WHERE telegram_id = $2',
      [inviter.telegram_id, inviteeIdStr],
    );

    const updatedInviterRes = await client.query<{ stars_balance: number }>(
      `UPDATE users
       SET stars_balance = stars_balance + 1,
           total_referrals = total_referrals + 1,
           updated_at = NOW()
       WHERE telegram_id = $1
       RETURNING stars_balance`,
      [inviter.telegram_id],
    );

    return {
      applied: true,
      inviterTelegramId: inviter.telegram_id,
      inviterStarsBalance: updatedInviterRes.rows[0]?.stars_balance ?? 1,
    };
  });
}

export async function consumeSummaryCredit(
  telegramId: string | number,
): Promise<SummaryCreditResult> {
  return withTransaction<SummaryCreditResult>(async (client) => {
    const res = await client.query<{
      summary_daily_limit: number;
      summary_used_today: number;
      is_today: boolean;
      stars_balance: number;
    }>(
      `SELECT
         summary_daily_limit,
         summary_used_today,
         (summary_last_reset = CURRENT_DATE) AS is_today,
         stars_balance
       FROM users
       WHERE telegram_id = $1
       FOR UPDATE`,
      [String(telegramId)],
    );

    const row = res.rows[0];
    if (!row) {
      return { allowed: false, source: 'none', remainingDaily: 0, starsBalance: 0 };
    }

    const usedToday = row.is_today ? row.summary_used_today : 0;

    if (usedToday < row.summary_daily_limit) {
      const nextUsed = usedToday + 1;
      await client.query(
        `UPDATE users
         SET summary_used_today = $1,
             summary_last_reset = CURRENT_DATE,
             updated_at = NOW()
         WHERE telegram_id = $2`,
        [nextUsed, String(telegramId)],
      );

      return {
        allowed: true,
        source: 'daily',
        remainingDaily: Math.max(0, row.summary_daily_limit - nextUsed),
        starsBalance: row.stars_balance,
      };
    }

    if (row.stars_balance > 0) {
      const nextStars = row.stars_balance - 1;
      await client.query(
        `UPDATE users
         SET stars_balance = $1,
             summary_used_today = $2,
             summary_last_reset = CURRENT_DATE,
             updated_at = NOW()
         WHERE telegram_id = $3`,
        [nextStars, usedToday, String(telegramId)],
      );

      return {
        allowed: true,
        source: 'star',
        remainingDaily: 0,
        starsBalance: nextStars,
      };
    }

    return {
      allowed: false,
      source: 'none',
      remainingDaily: 0,
      starsBalance: 0,
    };
  });
}

export async function updateStatus(
  userId: number,
  status: UserStatus,
): Promise<Pick<User, 'id' | 'telegram_id' | 'status'> | null> {
  return queryOne<Pick<User, 'id' | 'telegram_id' | 'status'>>(
    `UPDATE users
     SET status = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, telegram_id, status`,
    [status, userId],
  );
}

export async function updateDeliveryChannel(
  telegramId: string | number,
  deliveryChannel: DeliveryChannel,
): Promise<Pick<User, 'id' | 'telegram_id' | 'email' | 'delivery_channel'> | null> {
  if (!ALLOWED_CHANNELS.includes(deliveryChannel)) {
    throw validationError(`Invalid delivery channel: ${deliveryChannel}`, { deliveryChannel });
  }

  return queryOne<Pick<User, 'id' | 'telegram_id' | 'email' | 'delivery_channel'>>(
    `UPDATE users
     SET delivery_channel = $1, updated_at = NOW()
     WHERE telegram_id = $2
     RETURNING id, telegram_id, email, delivery_channel`,
    [deliveryChannel, String(telegramId)],
  );
}

export async function updatePreferredHour(
  telegramId: string | number,
  hour: number,
): Promise<Pick<User, 'id' | 'telegram_id' | 'email' | 'preferred_hour'> | null> {
  if (!Number.isInteger(hour) || !(ALLOWED_DELIVERY_HOURS as readonly number[]).includes(hour)) {
    throw validationError(`Invalid preferred hour: ${hour}`, { hour });
  }

  return queryOne<Pick<User, 'id' | 'telegram_id' | 'email' | 'preferred_hour'>>(
    `UPDATE users
     SET preferred_hour = $1, updated_at = NOW()
     WHERE telegram_id = $2
     RETURNING id, telegram_id, email, preferred_hour`,
    [hour, String(telegramId)],
  );
}

export async function updateSubscribedCategories(
  telegramId: string | number,
  categories: readonly string[],
): Promise<Pick<User, 'id' | 'telegram_id' | 'email' | 'subscribed_categories'> | null> {
  if (categories.length === 0) {
    throw validationError('At least one category must be selected');
  }

  const sanitized = Array.from(new Set<string>(categories)).filter(
    (cat: string): cat is CategoryKey => (ALLOWED_CATEGORIES as readonly string[]).includes(cat),
  );

  if (sanitized.length === 0) {
    throw validationError('No valid categories provided', { categories });
  }

  return queryOne<Pick<User, 'id' | 'telegram_id' | 'email' | 'subscribed_categories'>>(
    `UPDATE users
     SET subscribed_categories = $1, updated_at = NOW()
     WHERE telegram_id = $2
     RETURNING id, telegram_id, email, subscribed_categories`,
    [sanitized, String(telegramId)],
  );
}

export async function findAllActive(): Promise<ActiveUser[]> {
  return queryMany<ActiveUser>(
    `SELECT id, telegram_id, username, email, delivery_channel,
            subscribed_categories, preferred_hour, last_sent_date
     FROM users
     WHERE status = 'active'
     ORDER BY id ASC`,
  );
}

export async function findActiveByHour(hour: number): Promise<ActiveUser[]> {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw validationError(`Invalid hour filter: ${hour}`, { hour });
  }

  return queryMany<ActiveUser>(
    `SELECT id, telegram_id, username, email, delivery_channel,
            subscribed_categories, preferred_hour, last_sent_date
     FROM users
     WHERE status = 'active'
       AND preferred_hour = $1
       AND (last_sent_date IS NULL OR last_sent_date < CURRENT_DATE)
     ORDER BY id ASC`,
    [hour],
  );
}

export async function markNewsletterSentToday(userIds: readonly number[]): Promise<void> {
  if (userIds.length === 0) {
    return;
  }

  await queryOne(
    `UPDATE users
     SET last_sent_date = CURRENT_DATE,
         newsletters_received = newsletters_received + 1,
         updated_at = NOW()
     WHERE id = ANY($1::int[])`,
    [userIds],
  );
}

export async function refundSummaryCredit(
  telegramId: string | number,
  source: 'daily' | 'star',
): Promise<void> {
  if (source === 'daily') {
    await queryOne(
      `UPDATE users
       SET summary_used_today = GREATEST(0, summary_used_today - 1),
           updated_at = NOW()
       WHERE telegram_id = $1`,
      [String(telegramId)],
    );
    return;
  }

  await queryOne(
    `UPDATE users
     SET stars_balance = stars_balance + 1,
         updated_at = NOW()
     WHERE telegram_id = $1`,
    [String(telegramId)],
  );
}

export async function incrementNewslettersReceived(userId: number): Promise<void> {
  await queryOne(
    `UPDATE users
     SET last_sent_date = CURRENT_DATE,
         newsletters_received = newsletters_received + 1,
         updated_at = NOW()
     WHERE id = $1`,
    [userId],
  );
}
