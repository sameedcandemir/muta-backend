import { AdminKeyService } from './admin-key.service';

describe('AdminKeyService', () => {
  const original = process.env.NOTIFY_ADMIN_KEY;
  beforeEach(() => (process.env.NOTIFY_ADMIN_KEY = 'dogru-anahtar'));
  afterAll(() => {
    if (original === undefined) delete process.env.NOTIFY_ADMIN_KEY;
    else process.env.NOTIFY_ADMIN_KEY = original;
  });

  it('yalnizca dogru sifreyi kabul eder', () => {
    const service = new AdminKeyService();
    expect(() => service.assertValid('dogru-anahtar', '1')).not.toThrow();
    expect(() => service.assertValid('yanlis', '1')).toThrow('hatalı');
    expect(() => service.assertValid(undefined, '1')).toThrow('hatalı');
  });

  it('sunucuda sifre ayarlanmamissa herkese kapalidir', () => {
    process.env.NOTIFY_ADMIN_KEY = '';
    expect(() => new AdminKeyService().assertValid('', '1')).toThrow('henüz ayarlanmamış');
  });

  it('10 hatali denemeden sonra o adresi kilitler, digerlerini etkilemez', () => {
    const service = new AdminKeyService();
    for (let i = 0; i < 10; i++) expect(() => service.assertValid('yanlis', '1')).toThrow('hatalı');
    expect(() => service.assertValid('dogru-anahtar', '1')).toThrow('Çok fazla');
    expect(() => service.assertValid('dogru-anahtar', '2')).not.toThrow();
  });
});
