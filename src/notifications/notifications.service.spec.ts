import { NotificationsService } from './notifications.service';

const token = (n: number) => `ExponentPushToken[abcdefghij${n}]`;

const setup = (devices: { token: string; language: string }[] = [], tickets: any[] = []) => {
  const prisma: any = {
    pushToken: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      findMany: jest.fn().mockResolvedValue(devices),
      count: jest.fn().mockResolvedValue(devices.length),
    },
    notificationLog: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 7 }),
      update: jest.fn(),
    },
  };
  const expo: any = {
    send: jest.fn().mockResolvedValue(tickets),
    getReceipts: jest.fn().mockResolvedValue({}),
  };
  return { prisma, expo, service: new NotificationsService(prisma, expo) };
};

describe('NotificationsService', () => {
  beforeEach(() => jest.spyOn(console, 'log').mockImplementation());

  it('gecersiz bildirim adresini reddeder, bilinmeyen dili Turkce sayar', async () => {
    const { service, prisma } = setup();
    await expect(service.register({ token: 'sahte' })).rejects.toThrow('Geçersiz');
    await service.register({ token: token(1), language: 'de', platform: 'ios' });
    expect(prisma.pushToken.upsert.mock.calls[0][0].create).toEqual({ token: token(1), language: 'tr', platform: 'ios' });
  });

  it('herkese kendi dilinde gonderir, cevirisi yoksa Turkcesini kullanir', async () => {
    const { service, expo, prisma } = setup(
      [
        { token: token(1), language: 'tr' },
        { token: token(2), language: 'en' },
        { token: token(3), language: 'ar' },
      ],
      [{ status: 'ok' }, { status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }],
    );
    const result = await service.sendManual({ title: ' Yeni sezon ', body: 'Geldi', title_en: 'New season', body_en: 'Here' });

    expect(expo.send.mock.calls[0][0].map((m: any) => m.title)).toEqual(['Yeni sezon', 'New season', 'Yeni sezon']);
    expect(result).toEqual({ deviceCount: 3, sentCount: 2, failedCount: 1 });
    // Uygulamayi silen cihaz listeden cikar
    expect(prisma.pushToken.deleteMany).toHaveBeenCalledWith({ where: { token: { in: [token(3)] } } });
    expect(prisma.notificationLog.update).toHaveBeenCalledWith({ where: { id: 7 }, data: { sentCount: 2, failedCount: 1 } });
  });

  it('bos, uzun ve tekrar gonderilen bildirimi gondermez', async () => {
    const { service, expo, prisma } = setup();
    await expect(service.sendManual({ title: ' ', body: 'x' })).rejects.toThrow('zorunludur');
    await expect(service.sendManual({ title: 'a'.repeat(61), body: 'x' })).rejects.toThrow('Başlık en fazla');
    await expect(service.sendManual({ title: 'a', body: 'x'.repeat(181) })).rejects.toThrow('Mesaj en fazla');
    prisma.notificationLog.findFirst.mockResolvedValue({ id: 1 });
    await expect(service.sendManual({ title: 'a', body: 'b' })).rejects.toThrow('az önce gönderildi');
    expect(expo.send).not.toHaveBeenCalled();
  });

  it('yeni urun bildiriminde urun adi olur, fiyat olmaz', async () => {
    const { service, expo } = setup([{ token: token(1), language: 'tr' }], [{ status: 'ok' }]);
    await service.notifyNewProduct({ id: 42, name_tr: 'Keten Gömlek', priceUSD: 1299, priceTRY: 45999 } as any);
    const [message] = expo.send.mock.calls[0][0];
    expect(message.body).toContain('Keten Gömlek');
    expect(JSON.stringify(message)).not.toMatch(/1299|45999|₺|\$/);
    expect(message.data).toEqual({ type: 'product', productId: 42 });
  });

  it('teslimat sonucunda kayitsiz cikan cihazi siler', async () => {
    jest.spyOn(console, 'error').mockImplementation();
    const { service, expo, prisma } = setup();
    expo.getReceipts.mockResolvedValue({ a: { status: 'ok' }, b: { status: 'error', details: { error: 'DeviceNotRegistered' } } });
    const pending = new Map([['a', token(1)], ['b', token(2)], ['c', token(3)]]);
    await service.checkReceipts(pending);
    expect(prisma.pushToken.deleteMany).toHaveBeenCalledWith({ where: { token: { in: [token(2)] } } });
    expect([...pending.keys()]).toEqual(['c']);
  });
});
