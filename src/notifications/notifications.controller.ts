import { Body, Controller, Get, Headers, HttpCode, Ip, Post } from '@nestjs/common';
import { AdminKeyService } from './admin-key.service';
import { NotificationsService } from './notifications.service';
import type { SendInput } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly adminKey: AdminKeyService,
  ) {}

  @Post('register')
  @HttpCode(200)
  register(@Body() body: { token?: string; language?: string; platform?: string }) {
    return this.notifications.register(body);
  }

  @Post('unregister')
  @HttpCode(200)
  unregister(@Body('token') token: string) {
    return this.notifications.unregister(token);
  }

  // Yonetici: kayitli cihaz sayisi ve son bildirimler (sifre dogrulamak icin de kullanilir)
  @Get('status')
  getStatus(@Headers('x-admin-key') key: string | undefined, @Ip() ip: string) {
    this.adminKey.assertValid(key, ip);
    return this.notifications.getStatus();
  }

  @Post('send')
  @HttpCode(200)
  send(@Headers('x-admin-key') key: string | undefined, @Ip() ip: string, @Body() body: SendInput) {
    this.adminKey.assertValid(key, ip);
    return this.notifications.sendManual(body);
  }
}
