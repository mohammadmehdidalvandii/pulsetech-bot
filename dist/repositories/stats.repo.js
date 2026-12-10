import { query } from '../config/db.js';
export async function getSystemStats() {
    const [usersRes, latestNewsletterRes, totalsRes, errorsRes] = await Promise.all([
        query(`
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
        query(`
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
        query(`
      SELECT
        (SELECT COUNT(*)::int FROM newsletters) AS total_newsletters,
        (SELECT COUNT(*)::int FROM deliveries WHERE status = 'sent') AS total_deliveries_sent
    `),
        query(`
      SELECT
        COUNT(*) FILTER (WHERE event_type IN ('error_error', 'error_critical'))::int AS errors_24h,
        COUNT(*) FILTER (WHERE event_type = 'error_warn')::int AS warnings_24h
      FROM system_events
      WHERE created_at >= NOW() - INTERVAL '24 hours'
    `),
    ]);
    const userRow = usersRes.rows[0];
    return {
        users: userRow,
        channels: {
            telegram: userRow.channel_telegram,
            email: userRow.channel_email,
            both: userRow.channel_both,
        },
        latestNewsletter: latestNewsletterRes.rows[0] || null,
        totals: totalsRes.rows[0],
        health: errorsRes.rows[0],
    };
}
