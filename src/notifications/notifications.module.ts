import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminKeyService } from './admin-key.service';
import { ExpoPushClient } from './expo-push.client';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [PrismaModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, AdminKeyService, ExpoPushClient],
  exports: [NotificationsService, AdminKeyService],
})
export class NotificationsModule {}
