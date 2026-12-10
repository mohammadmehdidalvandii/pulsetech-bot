import { queryOne } from '../db/query.js';
import { createAppError } from '../errors/AppError.js';
export async function createMessage(userId, message) {
    const created = await queryOne(`INSERT INTO support_messages (user_id, message)
     VALUES ($1, $2)
     RETURNING id, user_id, message, status, created_at`, [userId, message]);
    if (!created) {
        throw createAppError('Failed to create support message', {
            statusCode: 500,
            code: 'DATABASE_ERROR',
            context: { userId },
        });
    }
    return created;
}
export async function findMessageById(messageId) {
    return queryOne(`SELECT
       sm.id,
       sm.user_id,
       sm.message,
       sm.admin_reply,
       sm.status,
       sm.created_at,
       sm.answered_at,
       u.telegram_id,
       u.username,
       u.email
     FROM support_messages sm
     JOIN users u ON u.id = sm.user_id
     WHERE sm.id = $1`, [messageId]);
}
export async function answerMessage(messageId, reply) {
    return queryOne(`UPDATE support_messages
     SET
       admin_reply = $2,
       status = 'answered',
       answered_at = NOW()
     WHERE id = $1
       AND status = 'open'
     RETURNING id, user_id, message, admin_reply, status, answered_at`, [messageId, reply]);
}
