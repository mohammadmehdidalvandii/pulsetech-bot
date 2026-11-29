import * as userRepo from '../repositories/user.repo.js';
import { logEvent } from '../repositories/event.repo.js';

const BATCH_SIZE = 10;
const BATCH_DELAY_MS = 1000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function chunkArray(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function isBlockedError(err) {
  const description = err?.description || err?.message || '';
  return (
    err?.error_code === 403 ||
    description.includes('bot was blocked by the user') ||
    description.includes('user is deactivated')
  );
}

/**
 * Broadcast an admin announcement to all active subscribers
 */
export async function broadcastAdminMessage(bot, text, adminId) {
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

  for (let i = 0; i < userBatches.length; i++) {
    const batch = userBatches[i];

    const results = await Promise.allSettled(
      batch.map(async (user) => {
        try {
          await bot.api.sendMessage(user.telegram_id, text);
          return 'sent';
        } catch (err) {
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
      })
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

    if (i < userBatches.length - 1) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  const stats = {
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