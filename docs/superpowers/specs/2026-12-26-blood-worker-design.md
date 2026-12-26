# Worker'ı Blood'a Taşıma: Tasarım

**Tarih:** 2026-12-26
**Durum:** Onaylandı (2026-12-26)
**Kapsam:** Sunucuda üretilen her şey (sayfa HTML'i, hesaplama, API, sitemap, paylaşım görseli) Blood'a
geçer. Tarayıcıdaki etkileşimli bileşenler React'te kalır.

Dokümanda **[karar]** ile işaretli maddeler kullanıcının seçimi, **[öneri]** ile işaretliler
tasarımı yazanın seçimidir ve itiraza açıktır.

## Problem

Site her gün on binlerce istek alıyor ve Worker'ın CPU süresi yüksek. Hedef, ortalama CPU süresini çok
büyük oranda düşürmek.

Cloudflare Workers analitiği, 2026-12-19 ile 12-26 arası:

| Ölçü | Değer |
|---|---|
| İstek | 502.846 (tam günlerde 55 bin ile 101 bin arası) |
| CPU P50 / P75 / P99 (başarılı istekler) | 33,5 ms / 54,9 ms / 379 ms |

Route kırılımı, 2026-12-26 yaklaşık 09.46 ile 09.55 UTC arası, canlı loglardan 570 saniyelik örnek. Cache
09.42 deploy'uyla sıfırlanmıştı, yani henüz dolmamıştı; cache'ten verilen yanıtlar Worker'ı çalıştırmadığı için burada yoktur:

| Route | İstek | CPU P50 / P95 | CPU payı |
|---|---|---|---|
| Araç sayfası | 290 | 40 ms / 278 ms | %85,8 |
| `/api/og` | 6 | 174 ms / 281 ms | %4,4 |
| `POST /api/calculate` | 9 | 42 ms / 132 ms | %2,0 |
| Diğer (çoğu Next sayfa geçişi) | 112 | 8-46 ms (P50) | %7,8 |
| Toplam | 417 | | 27,6 CPU-saniye |

Araç sayfası ile hesaplama API'si birlikte CPU'nun %87,8'i, yani faz 1'in sırası doğru. 290 araç sayfasına
karşılık 9 hesaplama çağrısı, bu isteklerin çoğunun JavaScript çalıştırmayan botlardan geldiğini
düşündürüyor. Botlar çok sayıda farklı aracı gezdiği için cache burada az yakalar; asıl kazanç Blood'dan beklenir.

Koddan görülen nedenler:

1. Veri ayda bir değişiyor, ama veri sayfalarının hepsi `force-dynamic`: aynı HTML her istekte React ile
   baştan üretiliyor. `/rehber` gibi prerender edilmiş sayfalar da Worker'dan geçiyor.
2. Araç sayfası açıldıktan 350 ms sonra, tramer girilmemiş olsa bile `POST /api/calculate` çağırıyor
   (`lib/useTramerCalculation.ts:65`). POST yanıtları cache'lenemez; JS çalıştıran her ziyaret ikinci bir
   Worker çağrısı demek.
3. `/api/og` PNG üretiyor. P99'un kaynağı olabilir; ölçülmedi.

## Hedefler

- Blood'dan sunulan sayfalarda, cache'e düşmeyen isteklerin CPU P50'si **5 ms'nin altında** **[öneri]**.
- Günlük **toplam** CPU süresinde belirgin düşüş. Cache isabetinde Worker hiç çalışmadığı için yalnızca
  P50'ye bakmak yanıltır: kalan istekler ağır olanlardır. İki ölçü birlikte izlenir.
- URL, başlık, açıklama, canonical, Open Graph, JSON-LD, başlık yapısı ve iç linkler aynı kalır.
- Fiyat, sunucudan gelen HTML'in gövdesinde yer alır (bugün yalnızca meta açıklamada ve JSON-LD'de var).

## Hedef olmayanlar

- Tarayıcı bileşenlerini Blood'a taşımak **[karar]**.
- Görsel yeniden tasarım, yeni özellik, D1 şeması veya `tramerli-ingest` değişikliği.
- Sıfır JavaScript: istek, yanıt ve D1 JS API'leridir, bu yüzden ince bir JS girişi kalıcıdır.

## Bunu başarısız yapacak şeyler

- Arama sıralamasını etkileyecek bir URL, başlık veya yapısal veri farkı.
- Yanlış fiyat ya da hesap sonucu.
- Pre-alpha bir dilin tek başına siteyi düşürebilmesi.

## Yaklaşımlar

| Yaklaşım | Artısı | Eksisi |
|---|---|---|
| A. Yalnızca cache, Next kalır | En az iş; tekrar eden isteklerin CPU'su sıfırlanır | İlk kez istenen sayfalar pahalı kalır; Blood isteğini karşılamaz |
| **B. Sunucu Blood, tarayıcı React, önde cache (seçilen)** | Hem isabet hem ıska ucuzlar; etkileşimli kod korunur | Sunucu şablonları yeniden yazılır; pre-alpha bağımlılık |
| C. Tarayıcı dahil her şey Blood | Tek dil | 22 bileşen için JS köprüsü gerekir; Worker CPU'suna katkısı yok |

**[karar]** B seçildi: CPU hedefine giden bütün kazanç sunucu tarafında, C yalnızca risk ekliyor.

Fizibilite denemesi: Blood 0.0.23 ile `wasm32-unknown-unknown` için derlenen küçük bir modül (17,9 KB, hiç
import'u yok) 85 KB'lık basit bir liste HTML'ini Node'da, geliştirici makinesinde ortalama 0,03 ms'de
üretti. Bu sayı D1 satırlarını çözmeyi, gerçek şablonları ve Cloudflare ortamını kapsamaz.

## Mimari

```
istek ─► Workers Cache ──isabet──► yanıt (Worker çalışmaz)
              │ ıska
              ▼
        JS girişi ── route Blood'da mı? ──hayır──► OpenNext (geçiş bitene kadar)
              │ evet                                    
              ▼                                         
        Blood WASM  ◄──── satırlar ────┐
              │                        │
              ├── "şu sorgular lazım" ─► D1
              └── "yanıt hazır" ───────► HTML / JSON / XML
```

### JS girişi

Tek işi taşımaktır; iş kuralı içermez. İsteği ve o anki zamanı Blood'a verir, istenen sorguları D1'de
çalıştırır, sonucu geri verir, dönen durum kodu, başlıklar ve gövdeyle yanıt kurar. Zamanı dışarıdan
vermek gerekir, çünkü Blood'ın WASM hedefinde saat yok.

### Blood çekirdeği

WASM senkron çalışır, D1 asenkrondur. Bu yüzden arayüz tek ve durumsuz bir fonksiyondur **[öneri]**:

    handle(istek, şimdi, şu ana kadarki sorgu sonuçları) -> Sorgular | Yanıt

Bağımlı sorgularda (önce araç, sonra fiyat geçmişi) fonksiyon yeniden çağrılır ve baştan hesaplar. Çağrılar
arasında bellekte istek durumu tutulmaz; aynı isolate'teki eşzamanlı istekler birbirine karışamaz.

- SQL metinleri Blood'dadır; değerler her zaman bağlı parametredir, metne eklenmez.
- HTML yazıcısı varsayılan olarak kaçış uygular. Ham HTML ayrı ve açıkça adlandırılmış bir çağrıdır.
- JSON-LD ve sayfaya gömülen JSON, `</script>` ile çıkışa karşı `<` karakterini kaçırır.

### React adaları

Hesaplayıcı, seçiciler, grafikler, harita ve paylaşım düğmeleri React'te kalır. Blood her adanın yerine
anlamlı statik HTML ve başlangıç verisini JSON olarak yazar; tarayıcıda React o alanı devralır.

- Hesaplayıcı ilk sonucu gömülü veriden alır. Tramer değişmedikçe `POST /api/calculate` atılmaz.
- Devralma sırasında sayfa zıplamamalı: statik HTML ile React çıktısı aynı yüksekliği kaplar.
- Next'e bağlı `Link` ve yönlendirme kullanımları düz bağlantıya döner.
- Adalar Vite ile derlenir; Blood dosya adlarını derleme manifestinden alır **[öneri]**.
- Tailwind `.blood` dosyalarını da tarar, yoksa oradaki sınıflar CSS'e girmez.
- IBM Plex Sans `next/font` yerine kendi dosyalarımızdan sunulur.

**Görünür fark:** sayfalar arası geçiş, Next'in istemci içi geçişi yerine normal sayfa yüklemesi olur.

## Cache

Workers Cache (`"cache": { "enabled": true }`) kullanılır. İsabette Worker çalışmaz ve CPU faturalanmaz.

| Yanıt | Cloudflare'de | Tarayıcıda |
|---|---|---|
| 200, Blood'dan: sayfa, sitemap, GET API | 30 gün; veri değişince cron temizler | saklanmaz, her seferinde doğrulanır |
| 200, henüz Next'ten: aynı türler | 3 saat | saklanmaz, her seferinde doğrulanır |
| `/api/og`, `/api/search` | saklanmaz (kendi iç cache'leri sürer) | bugünkü gibi |
| 404 | 1 dakika | saklanmaz |
| Yönlendirme, 5xx, POST | saklanmaz | saklanmaz |
| Tanınmayan sorgu parametresi içeren istek | saklanmaz | saklanmaz |

Uyulması gerekenler:

- **Blood sayfaları 30 gün saklanır, veri değişince temizlenir.** Saatlik cron (`worker/cache-purge.ts`) yeni
  bir içe aktarmadan, ayın 2'sinde 06:00 UTC'den (biten ayın kuru), 11'inde 00:00 UTC'den ("GÜNCEL" rozeti) ve
  İstanbul'da yılbaşından sonraki 3 saat boyunca, ayrıca kur fiyat ayının gerisindeyken her saat ve
  içe aktarma 72 saatten yeniyse 06:00 UTC'de bütün sayfa cache'ini boşaltır. Temizlemeyi cron değil,
  cron'un Worker'ın kendisine gönderdiği istek yapar: `scheduled` içinde purge hiçbir şey silmiyor. Yeni ay Blood sayfalarında yaklaşık 1 saat içinde görünür.
- **Next sayfalarında üst üste binen süreler toplamda 6 saati geçmez.** Next sayfaları altta sorgu cache'i (`lib/cache.ts`)
  kullanıyor. Geçiş boyunca bu cache 6 saatten 3 saate iner, Next sayfalarının sayfa cache'i de 3 saat
  olur; cron sorgu cache'ini temizleyemez. Blood sayfaları sorgu cache'ini kullanmaz. İki sözün de tutması için
  `stale-while-revalidate` açılmaz ve hata anında eski yanıt sunma da kapatılır (`stale-if-error=0`).
- **Başlıksız yanıt da saklanır.** Cloudflare, `Cache-Control` içermeyen 200 yanıtını 2 saat saklıyor.
  Bugün `/api/years` böyle. JS girişi, başlığı olmayan her yanıta `no-store` ekler; cache yalnızca açıkça
  istenince çalışır.
- **Alan adı anahtarda yok.** Yanıt içeriği isteğin host'una göre değişemez.
- **Deploy cache'i sıfırlar** (varsayılan davranış korunur). Deploy sonrası CPU kısa süre yükselir;
  ölçümler deploy'dan sonraki ilk 24 saati dışarıda bırakır.

**Maliyet notu:** cache açılınca bugün ücretsiz olan statik dosya istekleri de normal Worker isteği olarak
faturalanıyor. İlk adımda bir hafta izlenir; artış CPU kazancını yerse cache yalnızca sayfaları sunan ayrı
bir giriş noktasına alınır.

## Hata yönetimi

- Blood trap ederse WASM örneği atılır ve yenisi kurulur. Geçiş sürerken istek OpenNext'e düşer; geçiş
  bittikten sonra 500 döner. İki durumda da olay loglanır.
- D1 hatası boş sayfa olarak sunulmaz: 5xx döner ve cache'lenmez.
- Hangi route'ların Blood'dan sunulacağı bir Worker değişkenidir. Sorunlu route, kod değiştirmeden eskiye
  döner.

## Doğruluk

- **Saf fonksiyonlar** (hesap, slug, Türkçe para/yüzde/tarih, tramer parametreleri): bugünkü TypeScript
  çıktıları sabit örnek dosyasına alınır, Blood testleri aynı dosyayı geçer. Türkçe `İ/ı`, yuvarlama
  sınırları ve boş değerler örneklere dahildir.
- **Sayfalar:** aynı D1 verisiyle eski ve yeni çıktı karşılaştırılır: durum kodu, yönlendirme hedefi,
  başlık, meta, canonical, JSON-LD, H1/H2 ve iç linkler. Fark, bilinen fark listesinde değilse adım geçmez.
- **API:** aynı isteklere aynı durum kodu ve aynı JSON, geçersiz gövdeler dahil.
- Mevcut React testleri kalan bileşenler için çalışmaya devam eder.

## Derleme

- Blood sürümü 0.0.23'e sabitlenir; yükseltme ayrı bir değişikliktir.
- CI (`.github/workflows/deploy.yml`) Blood'ı sağlama toplamı doğrulanmış arşivden kurar; Clang 16+ ve
  `wasm-ld` gerekir. Kalite kapısına `blood check`, `blood lint` ve `blood test` eklenir.
- Worker adı `tramerli` ve mevcut binding'ler değişmez.

## Geçiş sırası

Her adım tek başına yayınlanır, ölçülür ve geri alınabilir.

1. **JS girişi ve cache.** Mevcut Next sayfalarının önüne girer. Blood'dan bağımsız kazanç getirir ve
   sonraki adımların zeminidir **[öneri]**.
2. **Araç sayfası** (`/hesapla/[year]/[brand]/[model]`) ve hesaplama API'si; gömülü ilk sonuç dahil.
3. **Karar noktası.** CPU hedefi tutmuyorsa veya Blood kararsızsa burada durulur; site 1. adımın
   kazancıyla çalışmaya devam eder.
4. Yıl ve marka sayfaları, ana sayfa, `/hesapla`.
5. `/bul`, `/istatistikler`, `/rehber`, sitemap'ler, `robots.txt` ve kalan API'ler.
6. **Paylaşım görseli** (`/api/og`). Blood'ın Türkçe metinli PNG'yi WASM'da üretebildiği önce küçük bir
   denemeyle doğrulanır. Üretemezse konu kullanıcıya döner; seçenek, görseli küçük bir JS modülünde
   bırakmaktır.
7. Next, OpenNext, `/api/revalidate` ve kullanılmayan sunucu kodu silinir; `CLAUDE.md`, `AGENTS.md` ve
   `README.md` güncellenir.

## Riskler

| Risk | Önlem |
|---|---|
| Blood pre-alpha, sürümler arası uyumluluk yok | Sabit sürüm, route bazlı geri dönüş, 3. adımda karar noktası |
| SEO regresyonu | Sayfa karşılaştırması; Search Console'da araç sayfaları 2. adımdan sonra izlenir |
| Blood'ı bilen az kişi var | SQL ve kurallar okunur kalır, örnek dosyalar davranışı belgeler |
| CPU'nun asıl kaynağı tahminden farklı çıkar | 1. adımdan önce route bazlı ölçüm alınır |

## Başlamadan önce gereken

Route bazlı CPU ölçümü. Cloudflare bağlantısına Workers Observability izni verilmesi ya da panelden route
kırılımının alınması yeterli.
