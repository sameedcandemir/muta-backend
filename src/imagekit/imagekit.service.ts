import { Injectable, InternalServerErrorException } from '@nestjs/common';

const UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';

@Injectable()
export class ImagekitService {
  // Fotoğraf ImageKit'e (ik.imagekit.io/mutastore) yüklenir ve kalıcı adresi döner.
  // Yüklenirken en fazla 1600 piksele küçültülüp JPG'ye çevrilir (iPhone HEIC orijinalleri birkaç MB).
  // Ekranlar gereken boyutu adresin sonuna "?tr=w-400" ekleyerek ister.
  async uploadImage(file: Express.Multer.File): Promise<string> {
    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
    if (!privateKey) throw new InternalServerErrorException('IMAGEKIT_PRIVATE_KEY tanımlı değil.');

    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(file.buffer)]), file.originalname || 'photo.jpg');
    form.append('fileName', `${Date.now()}.jpg`);
    form.append('folder', '/muta_products');
    form.append('useUniqueFileName', 'true');
    form.append('transformation', JSON.stringify({ pre: 'w-1600,h-1600,c-at_max,f-jpg,q-80' }));

    const response = await fetch(UPLOAD_URL, {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${privateKey}:`).toString('base64')}` },
      body: form,
    });
    const result: any = await response.json().catch(() => ({}));
    if (!response.ok || !result.url) {
      throw new Error(`ImageKit ${response.status}: ${result.message || 'yükleme başarısız'}`);
    }
    return result.url;
  }
}
