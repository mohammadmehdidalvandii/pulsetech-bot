import { queryOne } from '../db/query.js';
import { createAppError } from '../errors/AppError.js';
import type { SupportMessage, User } from '../types/index.js';

export type CreatedSupportMessage = Pick<
  SupportMessage,
  'id' | 'user_id' | 'message' | 'status' | 'created_at'
>;

export type SupportMessageWithUser = SupportMessage &
  Pick<User, 'telegram_id' | 'username' | 'email'>;

export type AnsweredSupportMessage = Pick<
  SupportMessage,
  'id' | 'user_id' | 'message' | 'admin_reply' | 'status' | 'answered_at'
>;

export async function createMessage(
  userId: number,
  message: string,
): Promise<CreatedSupportMessage> {
  const created = await queryOne<CreatedSupportMessage>(
    `INSERT INTO support_messages (user_id, message)
     VALUES ($1, $2)
     RETURNING id, user_id, message, status, created_at`,
    [userId, message],
  );

  if (!created) {
    throw createAppError('Failed to create support message', {
      statusCode: 500,
      code: 'DATABASE_ERROR',
      context: { userId },
    });
  }

  return created;
}

export async function findMessageById(messageId: number): Promise<SupportMessageWithUser | null> {
  return queryOne<SupportMessageWithUser>(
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
    [messageId],
  );
}

export async function answerMessage(
  messageId: number,
  reply: string,
): Promise<AnsweredSupportMessage | null> {
  return queryOne<AnsweredSupportMessage>(
    `UPDATE support_messages
     SET
       admin_reply = $2,
       status = 'answered',
       answered_at = NOW()
     WHERE id = $1
       AND status = 'open'
     RETURNING id, user_id, message, admin_reply, status, answered_at`,
    [messageId, reply],
  );
}
