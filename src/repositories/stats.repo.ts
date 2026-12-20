import { queryMany, queryOne } from '../db/query.js';

export interface UserStatsRow {
  total: number;
  active: number;
  blocked: number;
  unsubscribed: number;
  new_24h: number;
  new_7d: number;
  channel_telegram: number;
  channel_email: number;
  channel_both: number;
}

export interface LatestNewsletterStats {
  id: number;
  title: string;
  items_count: number;
  created_at: Date;
  sent: number;
  pending: number;
  failed: number;
}

export interface TotalsStatsRow {
  total_newsletters: number;
  total_deliveries_sent: number;
}

export interface HealthStatsRow {
  errors_24h: number;
  warnings_24h: number;
}

export interface SystemStats {
  users: UserStatsRow;
  channels: {
    telegram: number;
    email: number;
    both: number;
  };
  latestNewsletter: LatestNewsletterStats | null;
  totals: TotalsStatsRow;
  health: HealthStatsRow;
}

export interface ReferralSummaryRow {
  total_referrals: number;
  unique_inviters: number;
  referrals_24h: number;
  referrals_7d: number;
  total_stars_distributed: number;
}

export interface TopReferrerRow {
  telegram_id: string;
  username: string | null;
  referral_code: string;
  total_referrals: number;
  stars_balance: number;
}

export interface ReferralStats {
  summary: ReferralSummaryRow;
  topReferrers: TopReferrerRow[];
}

const DEFAULT_USER_STATS: UserStatsRow = {
  total: 0,
  active: 0,
  blocked: 0,
  unsubscribed: 0,
  new_24h: 0,
  new_7d: 0,
  channel_telegram: 0,
  channel_email: 0,
  channel_both: 0,
};

const DEFAULT_TOTALS_STATS: TotalsStatsRow = {
  total_newsletters: 0,
  total_deliveries_sent: 0,
};

const DEFAULT_HEALTH_STATS: HealthStatsRow = {
  errors_24h: 0,
  warnings_24h: 0,
};

const DEFAULT_REFERRAL_SUMMARY: ReferralSummaryRow = {
  total_referrals: 0,
  unique_inviters: 0,
  referrals_24h: 0,
  referrals_7d: 0,
  total_stars_distributed: 0,
};

export async function getSystemStats(): Promise<SystemStats> {
  const [usersRow, latestNewsletter, totalsRow, healthRow] = await Promise.all([
    queryOne<UserStatsRow>(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'active')::int AS active,
        COUNT(*) FILTER (WHERE status = 'blocked')::int AS blocked,
        COUNT(*) FILTER (WHERE status = 'unsubscribed')::int AS unsubscribed,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')::int AS new_24h,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS new_7d,
        COUNT(*) FILTER (WHERE status = 'active' AND COALESCE(delivery_channel, 'telegram') = 'telegram')::int AS channel_telegram,
        COUNT(*) FILTER (WHERE status = 'active' AND delivery_channel = 'email')::int AS channel_email,
        COUNT(*) FILTER (WHERE status = 'active' AND delivery_channel = 'both')::int AS channel_both
      FROM users
    `),
    queryOne<LatestNewsletterStats>(`
      SELECT
        n.id,
        n.title,
        n.items_count,
        n.created_at,
        COUNT(d.id) FILTER (WHERE d.status = 'sent')::int AS sent,
        COUNT(d.id) FILTER (WHERE d.status = 'pending')::int AS pending,
        COUNT(d.id) FILTER (WHERE d.status = 'failed')::int AS failed
      FROM newsletters n
      LEFT JOIN deliveries d ON d.newsletter_id = n.id
      GROUP BY n.id, n.title, n.items_count, n.created_at
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT 1
    `),
    queryOne<TotalsStatsRow>(`
      SELECT
        (SELECT COUNT(*)::int FROM newsletters) AS total_newsletters,
        (SELECT COUNT(*)::int FROM deliveries WHERE status = 'sent') AS total_deliveries_sent
    `),
    queryOne<HealthStatsRow>(`
      SELECT
        COUNT(*) FILTER (WHERE event_type IN ('error_error', 'error_critical'))::int AS errors_24h,
        COUNT(*) FILTER (WHERE event_type = 'error_warn')::int AS warnings_24h
      FROM system_events
      WHERE created_at >= NOW() - INTERVAL '24 hours'
    `),
  ]);

  const users = usersRow ?? DEFAULT_USER_STATS;
  const totals = totalsRow ?? DEFAULT_TOTALS_STATS;
  const health = healthRow ?? DEFAULT_HEALTH_STATS;

  return {
    users,
    channels: {
      telegram: users.channel_telegram,
      email: users.channel_email,
      both: users.channel_both,
    },
    latestNewsletter,
    totals,
    health,
  };
}

export async function getReferralStats(limit = 10): Promise<ReferralStats> {
  const [summaryRow, topReferrers] = await Promise.all([
    queryOne<ReferralSummaryRow>(`
      SELECT
        COUNT(*)::int AS total_referrals,
        COUNT(DISTINCT inviter_telegram_id)::int AS unique_inviters,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')::int AS referrals_24h,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS referrals_7d,
        COALESCE((SELECT SUM(stars_balance)::int FROM users), 0) AS total_stars_distributed
      FROM referrals
    `),
    queryMany<TopReferrerRow>(
      `
      SELECT
        telegram_id,
        username,
        referral_code,
        total_referrals,
        stars_balance
      FROM users
      WHERE total_referrals > 0
      ORDER BY total_referrals DESC, stars_balance DESC, id ASC
      LIMIT $1
      `,
      [limit],
    ),
  ]);

  return {
    summary: summaryRow ?? DEFAULT_REFERRAL_SUMMARY,
    topReferrers,
  };
}
