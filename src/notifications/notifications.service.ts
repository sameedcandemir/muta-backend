import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ExpoPushClient, PushTicket } from './expo-push.client';

type Language = 'tr' | 'en' | 'ar';
type LocalizedText = { title: string; body: string };
type LocalizedMessage = Record<Language, LocalizedText>;

export interface SendInput {
  title?: unknown;
  body?: unknown;
  title_en?: unknown;
  body_en?: unknown;
  title_ar?: unknown;
  body_ar?: unknown;
}

export interface SendResult {
  deviceCount: number;
  sentCount: number;
  failedCount: number;
}

const TITLE_MAX = 60;
const BODY_MAX = 180;
const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;
const RECEIPT_DELAYS_MS = [30_000, 10 * 60_000];
const TOKEN_PATTERN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$/;

const toLanguage = (value: unknown): Language => (value === 'en' || value === 'ar' ? value : 'tr');
const toText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly expo: ExpoPushClient,
  ) {}

  async register(input: { token?: unknown; language?: unknown; platform?: unknown }) {
    const token = toText(input?.token);
    if (!TOKEN_PATTERN.test(token)) throw new BadRequestException('Geçersiz bildirim adresi.');
    const language = toLanguage(input.language);
    const platform = input.platform === 'ios' || input.platform === 'android' ? input.platform : null;

    await this.prisma.pushToken.upsert({
      where: { token },
      update: { language, platform },
      create: { token, language, platform },
    });
    return { success: true };
  }

  async unregister(token: unknown) {
    await this.prisma.pushToken.deleteMany({ where: { token: toText(token) } });
    return { success: true };
  }

  async getStatus() {
    const [deviceCount, history] = await Promise.all([
      this.prisma.pushToken.count(),
      this.prisma.notificationLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10 }),
    ]);
    return { deviceCount, history };
  }

  // Yoneticinin yazdigi bildirim. EN/AR metni girilmemisse o dildeki musterilere Turkcesi gider.
  async sendManual(input: SendInput): Promise<SendResult> {
    const tr = { title: toText(input?.title), body: toText(input?.body) };
    if (!tr.title || !tr.body) throw new BadRequestException('Bildirim başlığı ve mesajı zorunludur.');

    const localized = (lng: 'en' | 'ar'): LocalizedText => ({
      title: toText(input[`title_${lng}`]) || tr.title,
      body: toText(input[`body_${lng}`]) || tr.body,
    });
    const message: LocalizedMessage = { tr, en: localized('en'), ar: localized('ar') };

    for (const text of Object.values(message)) {
      if (text.title.length > TITLE_MAX) throw new BadRequestException(`Başlık en fazla ${TITLE_MAX} karakter olabilir.`);
      if (text.body.length > BODY_MAX) throw new BadRequestException(`Mesaj en fazla ${BODY_MAX} karakter olabilir.`);
    }

    // Baglanti kopup tekrar basilirsa ayni bildirim musteriye iki kez gitmesin.
    const duplicate = await this.prisma.notificationLog.findFirst({
      where: { type: 'MANUAL', title: tr.title, body: tr.body, createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) } },
    });
    if (duplicate) throw new ConflictException('Bu bildirim az önce gönderildi. Tekrar göndermek için birkaç dakika bekleyin.');

    return this.broadcast('MANUAL', message, { type: 'general' });
  }

  // Yeni urun bildirimi. Fiyat bilerek yazilmaz.
  async notifyNewProduct(product: { id: number; name_tr: string; name_en?: string; name_ar?: string }): Promise<SendResult> {
    const nameTr = toText(product.name_tr);
    return this.broadcast(
      'PRODUCT',
      {
        tr: { title: 'Yeni ürün geldi', body: `${nameTr} şimdi MUTΛ'da. İncelemek için dokunun.` },
        en: { title: 'New arrival', body: `${toText(product.name_en) || nameTr} is now on MUTΛ. Tap to view.` },
        ar: { title: 'وصل منتج جديد', body: `${toText(product.name_ar) || nameTr} متوفر الآن في MUTΛ. اضغط للعرض.` },
      },
      { type: 'product', productId: product.id },
      product.id,
    );
  }

  private async broadcast(type: 'MANUAL' | 'PRODUCT', message: LocalizedMessage, data: Record<string, unknown>, productId?: number) {
    const log = await this.prisma.notificationLog.create({
      data: { type, title: message.tr.title, body: message.tr.body, productId: productId ?? null },
    });

    const devices = await this.prisma.pushToken.findMany({ select: { token: true, language: true } });
    const tickets = await this.expo.send(devices.map((device) => ({ to: device.token, ...message[toLanguage(device.language)], data })));

    const sentCount = tickets.filter((ticket) => ticket.status === 'ok').length;
    const failedCount = tickets.length - sentCount;
    await this.prisma.notificationLog.update({ where: { id: log.id }, data: { sentCount, failedCount } });

    const pending = new Map<string, string>(); // teslimat numarasi -> cihaz
    const results = tickets.map((ticket, i) => ({ ticket, token: devices[i].token }));
    results.forEach(({ ticket, token }) => {
      if (ticket.status === 'ok' && ticket.id) pending.set(ticket.id, token);
    });
    await this.removeDeadTokens(results);
    this.scheduleReceiptCheck(pending);

    console.log(`🔔 MUTA BİLDİRİM: ${type} -> ${sentCount} gönderildi, ${failedCount} başarısız`);
    return { deviceCount: devices.length, sentCount, failedCount };
  }

  // Uygulamayi silen veya bildirimi kapatan cihazlar listeden cikarilir.
  private async removeDeadTokens(results: { ticket: PushTicket; token: string }[]) {
    const dead = results.filter(({ ticket }) => ticket.details?.error === 'DeviceNotRegistered').map(({ token }) => token);
    if (dead.length > 0) await this.prisma.pushToken.deleteMany({ where: { token: { in: dead } } });
  }

  // Apple'in teslimat sonucu gonderimden sonra belli olur. Sunucu bu arada uyursa kontrol atlanir, gonderim etkilenmez.
  private scheduleReceiptCheck(pending: Map<string, string>, attempt = 0) {
    if (pending.size === 0 || attempt >= RECEIPT_DELAYS_MS.length) return;
    setTimeout(() => {
      this.checkReceipts(pending)
        .catch((error) => console.error('❌ MUTA BİLDİRİM SONUÇ HATASI:', error?.message || error))
        .finally(() => this.scheduleReceiptCheck(pending, attempt + 1));
    }, RECEIPT_DELAYS_MS[attempt]).unref();
  }

  async checkReceipts(pending: Map<string, string>) {
    const receipts = await this.expo.getReceipts([...pending.keys()]);
    const results: { ticket: PushTicket; token: string }[] = [];
    for (const [id, ticket] of Object.entries(receipts)) {
      const token = pending.get(id);
      if (!token) continue;
      pending.delete(id);
      results.push({ ticket, token });
      if (ticket.status === 'error') console.error('❌ MUTA BİLDİRİM TESLİM EDİLEMEDİ:', ticket.details?.error || ticket.message);
    }
    await this.removeDeadTokens(results);
  }
}
