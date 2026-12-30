import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { ImagekitModule } from '../imagekit/imagekit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module'; // Prisma bağlantısı için eklendi

@Module({
  imports: [
    NotificationsModule, // Yeni urun bildirimi
    ImagekitModule,   // Resim yükleme yeteneği kazandırır
    PrismaModule,     // Veritabanı (Neon) işlemlerini yapabilmesini sağlar
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}