
import { query } from '../config/db.js';

export async function createMessage(userId, message) {
  const { rows } = await query(
    `INSERT INTO support_messages (user_id, message)
     VALUES ($1, $2)
     RETURNING id, user_id, message, status, created_at`,
    [userId, message]
  );

  return rows[0];
}

export async function findMessageById(messageId) {
  const { rows } = await query(
    `SELECT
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
     WHERE sm.id = $1`,
    [messageId]
  );

  return rows[0] || null;
}

export async function answerMessage(messageId, reply) {
  const { rows } = await query(
    `UPDATE support_messages
     SET
       admin_reply = $2,
       status = 'answered',
       answered_at = NOW()
     WHERE id = $1
       AND status = 'open'
     RETURNING id, user_id, message, admin_reply, status, answered_at`,
    [messageId, reply]
  );

  return rows[0] || null;
}
