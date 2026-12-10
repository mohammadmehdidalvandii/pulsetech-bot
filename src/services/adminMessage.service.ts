import type { Bot } from 'grammy';
import { logEvent } from '../repositories/event.repo.js';
import * as userRepo from '../repositories/user.repo.js';
import { chunkArray } from '../utils/array.js';
import { isBlockedError } from '../utils/telegramErrors.js';
import { sleep } from '../utils/time.js';

const BATCH_SIZE = 10;
const BATCH_DELAY_MS = 1000;

export interface AdminBroadcastStats {
  total: number;
  sent: number;
  blocked: number;
  failed: number;
}

type SingleDeliveryOutcome = 'sent' | 'blocked' | 'failed';

/**
 * Broadcast an admin announcement to all active subscribers
 */
export async function broadcastAdminMessage(
  bot: Bot,
  text: string,
  adminId: string | number,
): Promise<AdminBroadcastStats> {
  const activeUsers = await userRepo.findAllActive();
  const userBatches = chunkArray(activeUsers, BATCH_SIZE);

  await logEvent('admin_broadcast_started', {
    admin_id: String(adminId),
    target_count: activeUsers.length,
    batch_size: BATCH_SIZE,
  });

  let sent = 0;
  let blocked = 0;
  let failed = 0;

  for (const [index, batch] of userBatches.entries()) {
    const results = await Promise.allSettled(
      batch.map(async (user): Promise<SingleDeliveryOutcome> => {
        try {
          await bot.api.sendMessage(user.telegram_id, text);
          return 'sent';
        } catch (err: unknown) {
          if (isBlockedError(err)) {
            await userRepo.updateStatus(user.id, 'blocked');
            await logEvent('user_blocked', {
              user_id: user.id,
              telegram_id: user.telegram_id,
              source: 'admin_broadcast',
            });
            return 'blocked';
          }
          return 'failed';
        }
      }),
    );

    for (const res of results) {
      if (res.status === 'fulfilled') {
        if (res.value === 'sent') sent++;
        else if (res.value === 'blocked') blocked++;
        else failed++;
      } else {
        failed++;
      }
    }

    if (index < userBatches.length - 1) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  const stats: AdminBroadcastStats = {
    total: activeUsers.length,
    sent,
    blocked,
    failed,
  };

  await logEvent('admin_broadcast_completed', {
    admin_id: String(adminId),
    ...stats,
  });

  return stats;
}
