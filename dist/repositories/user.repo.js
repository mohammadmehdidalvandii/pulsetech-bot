import { queryMany, queryOne } from '../db/query.js';
import { createAppError, validationError } from '../errors/AppError.js';
import { CATEGORY_KEYS, } from '../types/index.js';
export const ALLOWED_CATEGORIES = CATEGORY_KEYS;
const ALLOWED_CHANNELS = ['telegram', 'email', 'both'];
const USER_SELECT_COLUMNS = `
  id, telegram_id, username, email, status, delivery_channel,
  subscribed_categories, consent_given, consent_at, created_at, updated_at
`;
export async function findById(id) {
    return queryOne(`SELECT ${USER_SELECT_COLUMNS} FROM users WHERE id = $1`, [id]);
}
export async function findByTelegramId(telegramId) {
    return queryOne(`SELECT ${USER_SELECT_COLUMNS} FROM users WHERE telegram_id = $1`, [
        String(telegramId),
    ]);
}
export async function existsByEmail(email) {
    const row = await queryOne('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
    return row !== null;
}
export async function createUser(input) {
    const { telegramId, username = null, email, deliveryChannel = 'telegram' } = input;
    const user = await queryOne(`INSERT INTO users (telegram_id, username, email, status, delivery_channel, consent_given, consent_at)
     VALUES ($1, $2, LOWER($3), 'active', $4, TRUE, NOW())
     RETURNING ${USER_SELECT_COLUMNS}`, [String(telegramId), username, email, deliveryChannel]);
    if (!user) {
        throw createAppError('Failed to create user record', {
            statusCode: 500,
            code: 'DATABASE_ERROR',
        });
    }
    return user;
}
export async function updateStatus(userId, status) {
    return queryOne(`UPDATE users
     SET status = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, telegram_id, status`, [status, userId]);
}
export async function updateDeliveryChannel(telegramId, deliveryChannel) {
    if (!ALLOWED_CHANNELS.includes(deliveryChannel)) {
        throw validationError(`Invalid delivery channel: ${deliveryChannel}`, { deliveryChannel });
    }
    return queryOne(`UPDATE users
     SET delivery_channel = $1, updated_at = NOW()
     WHERE telegram_id = $2
     RETURNING id, telegram_id, email, delivery_channel`, [deliveryChannel, String(telegramId)]);
}
export async function updateSubscribedCategories(telegramId, categories) {
    if (categories.length === 0) {
        throw validationError('At least one category must be selected');
    }
    const sanitized = Array.from(new Set(categories)).filter((cat) => ALLOWED_CATEGORIES.includes(cat));
    if (sanitized.length === 0) {
        throw validationError('No valid categories provided', { categories });
    }
    return queryOne(`UPDATE users
     SET subscribed_categories = $1, updated_at = NOW()
     WHERE telegram_id = $2
     RETURNING id, telegram_id, email, subscribed_categories`, [sanitized, String(telegramId)]);
}
export async function findAllActive() {
    return queryMany(`SELECT id, telegram_id, username, email, delivery_channel, subscribed_categories
     FROM users
     WHERE status = 'active'
     ORDER BY id ASC`);
}
