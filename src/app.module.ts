import { Module } from '@nestjs/common';
import { AppController } from './app.controller'; // 👈 YENİ: Kapımızı merkeze çağırıyoruz
import { AppService } from './app.service';       // 👈 YENİ: İşçimizi merkeze çağırıyoruz
import { ProductsModule } from './products/products.module';
import { AuthModule } from './auth/auth.module';
import { OrdersModule } from './orders/orders.module';
import { UsersModule } from './users/users.module'; 
import { PrismaModule } from './prisma/prisma.module'; 
import { ImagekitModule } from './imagekit/imagekit.module';
import { AccountingModule } from './accounting/accounting.module';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
  imports: [
    PrismaModule,     // Ana veritabanı motoru
    ProductsModule,   // Ürün yönetimi
    AuthModule,       // Giriş ve yetkilendirme
    OrdersModule,     // Sipariş işlemleri
    UsersModule,      // Müşteri kayıt ve sorgulama
    ImagekitModule,   // Ürün fotoğrafları ImageKit'e yüklenir
    AccountingModule,
    NotificationsModule, // Anlik bildirimler (Expo Push)
  ],
  controllers: [AppController], // 👈 İŞTE 404 HATASINI ÇÖZEN SATIR! Kapıyı açtık.
  providers: [AppService],      // 👈 İşçimizin görevlerini resmi olarak başlattık.
})
export class AppModule {}
