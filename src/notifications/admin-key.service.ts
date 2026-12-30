import { ForbiddenException, HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';

const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest();

// Bildirim sifresi (NOTIFY_ADMIN_KEY) yalnizca sunucuda durur, uygulamanin icine gomulmez.
@Injectable()
export class AdminKeyService {
  private readonly failures = new Map<string, { count: number; resetAt: number }>();

  // Sifre dogruysa sessizce gecer, degilse anlamli bir HTTP hatasi firlatir.
  assertValid(key: string | undefined, ip = 'bilinmiyor'): void {
    const expected = (process.env.NOTIFY_ADMIN_KEY || '').trim();
    if (!expected) throw new ServiceUnavailableException('Bildirim şifresi sunucuda henüz ayarlanmamış.');

    const now = Date.now();
    const record = this.failures.get(ip);
    if (record && record.resetAt <= now) this.failures.delete(ip);
    else if (record && record.count >= MAX_FAILURES) {
      throw new HttpException('Çok fazla hatalı deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.', HttpStatus.TOO_MANY_REQUESTS);
    }

    if (key && timingSafeEqual(sha256(key.trim()), sha256(expected))) {
      this.failures.delete(ip);
      return;
    }

    // Anahtarsiz istek tahmin denemesi degildir (eski uygulama surumleri de boyle gelir).
    if (key) {
      const current = this.failures.get(ip);
      this.failures.set(ip, { count: (current?.count ?? 0) + 1, resetAt: current?.resetAt ?? now + FAILURE_WINDOW_MS });
      if (this.failures.size > 5000) this.failures.clear();
    }
    throw new ForbiddenException('Bildirim şifresi hatalı.');
  }
}
