const RETRY_DELAYS_MS = [300, 1200];

// Ucretsiz veritabani bostayken uyur ve acik baglantiyi kapatabilir; ilk istek bu yuzden hata alabilir.
// YALNIZCA okuma sorgulari icindir: yazma islemi tekrarlanirsa kayit iki kez olusabilir.
export async function retryRead<T>(label: string, read: () => Promise<T>, delays = RETRY_DELAYS_MS): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await read();
    } catch (error: any) {
      if (attempt >= delays.length) throw error;
      console.warn(`⚠️ MUTA VERİTABANI: ${label} okunamadı, tekrar deneniyor (${attempt + 1}):`, error?.code || '', error?.message || error);
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }
}
