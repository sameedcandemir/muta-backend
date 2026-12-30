import { Injectable } from '@nestjs/common';

// Expo Push API (https://docs.expo.dev/push-notifications/sending-notifications/)
const CHUNK_SIZE = 100; // tek istekte en fazla 100 bildirim
const RECEIPT_CHUNK_SIZE = 300;
const REQUEST_TIMEOUT_MS = 15_000;

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface PushTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

const chunk = <T>(items: T[], size: number): T[][] => {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
};

@Injectable()
export class ExpoPushClient {
  // Yerel testte sahte sunucuya yonlendirmek icin degistirilebilir.
  private readonly baseUrl = process.env.EXPO_PUSH_BASE_URL || 'https://exp.host/--/api/v2/push';

  private async post(path: string, payload: unknown): Promise<any> {
    const response = await fetch(`${this.baseUrl}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Expo push servisi ${response.status} dondurdu`);
    return response.json();
  }

  // Donen liste, gonderilen mesajlarla ayni siradadir. Bir grup basarisiz olursa digerleri yine gonderilir.
  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    const tickets: PushTicket[] = [];
    for (const group of chunk(messages, CHUNK_SIZE)) {
      try {
        const result = await this.post(
          'send',
          group.map((message) => ({ ...message, sound: 'default', channelId: 'default', ttl: 3 * 24 * 60 * 60 })),
        );
        const data: PushTicket[] = Array.isArray(result?.data) ? result.data : [];
        group.forEach((_, i) => tickets.push(data[i] ?? { status: 'error', message: 'Expo yaniti eksik' }));
      } catch (error: any) {
        console.error('❌ MUTA BİLDİRİM HATASI:', error?.message || error);
        group.forEach(() => tickets.push({ status: 'error', message: String(error?.message || error) }));
      }
    }
    return tickets;
  }

  // Teslimat sonuclari; henuz hazir olmayanlar yanitta yer almaz.
  async getReceipts(ids: string[]): Promise<Record<string, PushTicket>> {
    const receipts: Record<string, PushTicket> = {};
    for (const group of chunk(ids, RECEIPT_CHUNK_SIZE)) {
      const result = await this.post('getReceipts', { ids: group });
      Object.assign(receipts, result?.data ?? {});
    }
    return receipts;
  }
}
