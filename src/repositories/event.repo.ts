import { query } from '../db/query.js';

export type EventDetails = Record<string, unknown>;

export async function logEvent(eventType: string, details: EventDetails = {}): Promise<void> {
  try {
    await query('INSERT INTO system_events (event_type, details) VALUES ($1, $2)', [
      eventType,
      JSON.stringify(details),
    ]);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`⚠️ Failed to write system event [${eventType}]:`, message);
  }
}
