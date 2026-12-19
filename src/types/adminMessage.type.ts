export interface AdminBroadcastStats {
  total: number;
  sent: number;
  blocked: number;
  failed: number;
}

export type SingleDeliveryOutcome = 'sent' | 'blocked' | 'failed';
