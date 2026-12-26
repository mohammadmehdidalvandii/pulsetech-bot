import { queryOne } from '../db/query.js';
import type { Newsletter } from '../types/index.js';

const NEWSLETTER_SELECT_COLUMNS = 'id, title, content_blocks, items_count, created_at';

export async function findById(id: number): Promise<Newsletter | null> {
  return queryOne<Newsletter>(
    `SELECT ${NEWSLETTER_SELECT_COLUMNS} FROM newsletters WHERE id = $1`,
    [id],
  );
}

export async function findLatest(): Promise<Newsletter | null> {
  return queryOne<Newsletter>(
    `SELECT ${NEWSLETTER_SELECT_COLUMNS} FROM newsletters ORDER BY created_at DESC, id DESC LIMIT 1`,
  );
}

export async function findLatestToday(): Promise<Newsletter | null> {
  return queryOne<Newsletter>(
    `SELECT ${NEWSLETTER_SELECT_COLUMNS}
     FROM newsletters
     WHERE (created_at AT TIME ZONE 'Asia/Tehran')::date = (NOW() AT TIME ZONE 'Asia/Tehran')::date
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
  );
}
