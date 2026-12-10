import { pool } from '../config/db.js';
import { createAppError } from '../errors/AppError.js';
export async function query(text, params) {
    try {
        return await pool.query(text, params);
    }
    catch (err) {
        throw createAppError('Database query failed', {
            statusCode: 500,
            code: 'DATABASE_ERROR',
            context: { sql: text },
            cause: err,
        });
    }
}
export async function queryOne(text, params) {
    const result = await query(text, params);
    return result.rows[0] ?? null;
}
export async function queryMany(text, params) {
    const result = await query(text, params);
    return result.rows;
}
