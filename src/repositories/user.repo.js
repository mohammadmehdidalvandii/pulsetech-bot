import { query } from '../config/db.js';

export async function findById(id) {
  const { rows } = await query(
    'SELECT id, telegram_id, username, email, status, delivery_channel, consent_given, consent_at, created_at FROM users WHERE id = $1',
    [id]
  );
  return rows[0] || null;
}

export async function findByTelegramId(telegramId) {
  const { rows } = await query(
    'SELECT id, telegram_id, username, email, status, delivery_channel, consent_given, consent_at, created_at FROM users WHERE telegram_id = $1',
    [telegramId]
  );
  return rows[0] || null;
}

export async function existsByEmail(email) {
  const { rows } = await query(
    'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
    [email]
  );
  return rows.length > 0;
}

export async function createUser({ telegramId, username, email, deliveryChannel = 'telegram' }) {
  const { rows } = await query(
    `INSERT INTO users (telegram_id, username, email, status, delivery_channel, consent_given, consent_at)
     VALUES ($1, $2, LOWER($3), 'active', $4, TRUE, NOW())
     RETURNING id, telegram_id, email, status, delivery_channel, consent_at`,
    [telegramId, username || null, email, deliveryChannel]
  );
  return rows[0];
}

export async function updateStatus(userId, status) {
  const { rows } = await query(
    `UPDATE users
     SET status = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, telegram_id, status`,
    [status, userId]
  );
  return rows[0] || null;
}

export async function updateDeliveryChannel(telegramId, deliveryChannel) {
  const allowedChannels = ['telegram', 'email', 'both'];
  if (!allowedChannels.includes(deliveryChannel)) {
    throw new Error(`Invalid delivery channel: ${deliveryChannel}`);
  }

  const { rows } = await query(
    `UPDATE users
     SET delivery_channel = $1, updated_at = NOW()
     WHERE telegram_id = $2
     RETURNING id, telegram_id, email, delivery_channel`,
    [deliveryChannel, telegramId]
  );
  return rows[0] || null;
}

export async function findAllActive() {
  const { rows } = await query(
    `SELECT id, telegram_id, username, email, delivery_channel
     FROM users
     WHERE status = 'active'
     ORDER BY id ASC`
  );
  return rows;
}