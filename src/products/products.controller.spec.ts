import { Test, TestingModule } from '@nestjs/testing';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { ImagekitService } from '../imagekit/imagekit.service';
import { AdminKeyService } from '../notifications/admin-key.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('ProductsController', () => {
  let controller: ProductsController;
  const products = { create: jest.fn() };
  const notifications = { notifyNewProduct: jest.fn() };
  const adminKey = { assertValid: jest.fn() };
  const body = { productCode: 'T-1', name_tr: 'Test', priceUSD: '10', colors: '[{"colorName":"Siyah"}]' };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(console, 'log').mockImplementation();
    jest.spyOn(console, 'error').mockImplementation();
    products.create.mockResolvedValue({ id: 5, name_tr: 'Test' });
    notifications.notifyNewProduct.mockResolvedValue({ deviceCount: 3, sentCount: 3, failedCount: 0 });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [
        { provide: ProductsService, useValue: products },
        { provide: ImagekitService, useValue: {} },
        { provide: NotificationsService, useValue: notifications },
        { provide: AdminKeyService, useValue: adminKey },
      ],
    }).compile();
    controller = module.get<ProductsController>(ProductsController);
  });

  it('istenirse yeni urunde bildirim gonderir', async () => {
    const result = await controller.createProduct([], { ...body, notify: 'true' }, 'anahtar', '1');
    expect(adminKey.assertValid).toHaveBeenCalledWith('anahtar', '1');
    expect(result.notification).toEqual({ success: true, deviceCount: 3, sentCount: 3, failedCount: 0 });
  });

  it('istenmezse (eski uygulama surumleri dahil) bildirim gondermez', async () => {
    const result = await controller.createProduct([], body, undefined, '1');
    expect(result.data.id).toBe(5);
    expect(result.notification).toBeNull();
    expect(notifications.notifyNewProduct).not.toHaveBeenCalled();
  });

  it('sifre hataliysa veya bildirim patlarsa urun yine kaydedilir', async () => {
    adminKey.assertValid.mockImplementationOnce(() => { throw new Error('hatali'); });
    const wrongKey = await controller.createProduct([], { ...body, notify: 'true' }, 'yanlis', '1');
    expect(notifications.notifyNewProduct).not.toHaveBeenCalled();
    expect(wrongKey).toMatchObject({ data: { id: 5 }, notification: { success: false } });

    notifications.notifyNewProduct.mockRejectedValueOnce(new Error('ag hatasi'));
    const failed = await controller.createProduct([], { ...body, notify: 'true' }, 'anahtar', '1');
    expect(failed).toMatchObject({ data: { id: 5 }, notification: { success: false } });
  });
});
