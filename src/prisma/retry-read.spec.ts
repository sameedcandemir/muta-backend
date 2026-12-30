import { retryRead } from './retry-read';

describe('retryRead', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation());

  it('gecici hatadan sonra sonucu dondurur', async () => {
    const read = jest.fn().mockRejectedValueOnce(new Error('baglanti koptu')).mockResolvedValue(['urun']);
    await expect(retryRead('Ürünler', read, [1, 1])).resolves.toEqual(['urun']);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('hata surerse sinirli sayida dener ve asil hatayi firlatir', async () => {
    const read = jest.fn().mockRejectedValue(new Error('veritabani kapali'));
    await expect(retryRead('Ürünler', read, [1, 1])).rejects.toThrow('veritabani kapali');
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('sorun yoksa tek sorgu yapar', async () => {
    const read = jest.fn().mockResolvedValue([]);
    await retryRead('Ürünler', read);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
