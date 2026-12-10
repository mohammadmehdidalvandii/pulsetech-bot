import { queryOne } from '../db/query.js';
const NEWSLETTER_SELECT_COLUMNS = 'id, title, content_blocks, items_count, created_at';
export async function findById(id) {
    return queryOne(`SELECT ${NEWSLETTER_SELECT_COLUMNS} FROM newsletters WHERE id = $1`, [id]);
}
export async function findLatest() {
    return queryOne(`SELECT ${NEWSLETTER_SELECT_COLUMNS} FROM newsletters ORDER BY created_at DESC, id DESC LIMIT 1`);
}
