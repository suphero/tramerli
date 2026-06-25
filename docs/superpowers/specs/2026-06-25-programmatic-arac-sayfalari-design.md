# Tramerli — Programmatic Araç Sayfaları (SEO) Tasarımı

**Tarih:** 2026-06-25
**Durum:** Onay bekliyor (rev. 2)
**Repo:** tramerli-frontend (+ tramerli-backend'e küçük okuma uçları)
**Domain:** tramerli.com · Marka: **Tramerli**

## Amaç

Google'da uzun-kuyruk araç aramalarını ("2020 bmw 520i kasko değeri", "2018 fiat
egea güncel değeri" vb.) yakalamak için, araç veritabanından **otomatik olarak**
araç-bazlı sayfalar üretmek. Her yaprak sayfa hem o araca özel resmî TSB güncel
kasko değerini gösterir hem de **araba bilgisi önceden dolu** bir tramer hesaplayıcı
sunar — yani aynı anda hem SEO açılış sayfası hem dönüşüm aracıdır.

Yeni/otoritesiz domain için en gerçekçi yol: kafa kelimelerde değil, rekabetin
neredeyse sıfır olduğu spesifik araç aramalarında ilk sayfaya çıkmak.

## Kapsam

- **Yeni (frontend):** `/hesapla/...` altında üç katmanlı sayfa ağacı (yıl → marka → model).
- **Yeni (frontend):** yıla bölünmüş çoklu sitemap; yapraklara JSON-LD + breadcrumb.
- **Yeni (backend):** `model_years`'ı kaynak alan, slug-bilen birkaç **okuma ucu** (katalog).
- **Değişen (frontend):** `lib/api.ts`'e sunucu-taraflı çağrı için iç ağ tabanı + katalog istemcisi.
- **Değişen (frontend):** mevcut `/hesapla` hesaplayıcısı, tam araç seçilince URL'ini
  kanonik yaprak adresine senkronlar (aşağıda).
- **Kapsam dışı (YAGNI):** blog/rehber içerik; kullanıcı hesabı; çoklu sunucu (multi-instance)
  paylaşımlı ISR cache; **tramerleri içeren "sonucu paylaş" linki** (açık buton + canonical
  temiz yola; sonraki iş).

## Tasarım İlkeleri (bu revizyonun çıkış noktaları)

1. **Kaynak = `model_years` tablosu.** Gezilebilir tüm yüzey (hub listeleri, "diğer yıllar"
   linkleri, sitemap) yalnızca bu tablodaki gerçek `(year, brand_code, model_code)`
   satırlarından üretilir. **Sonuç:** Site içinde tıklayarak asla 404'e düşülmez.
2. **Slug'ı backend sahiplenir.** İsim→slug üretimi ve çakışma çözümü tek yerde (Go).
   Frontend slug çözmez/çakışma yönetmez; backend'in döndüğü kanonik slug'ı kullanır.
3. **Tek hesaplayıcı, araç-bazında adreslenebilir.** Ayrı bir kopya araç bölümü yok;
   yaprak sayfa = mevcut hesaplayıcının URL'den önceden doldurulmuş hâli.
4. **Sıra her zaman yıl → marka → model.**

## Veri Bağlamı (canlı DB'den doğrulandı)

- 21 yıl (2005–2026), 208 marka, 33.071 model, **108.870 `(marka×model×yıl)` satırı**.
- "Model" = donanım/versiyon (örn. `520IA`, `318i SALON E46`); çoğu model 1–4 yıl yaşar.
- Bir model `(brand_code, model_code)` ile tanımlı ve **yıllar arası sabittir**; o modelin
  yılları = `model_years`'ta o çiftle eşleşen satırlar (örn. ADRIA Matrix Plus kod 1001 →
  2018–2025).
- Uç durum: aynı model **ismi** nadiren 2 farklı koda düşebiliyor (örn. AUDI RS3 Sportback)
  → slug çakışması; backend deterministik kuralla çözer (aşağıda).
- `POST /calculate` boş tramer ile `current_price` + geçerlilik tarihlerini döner.

## URL Yapısı (`/hesapla` altında, yıl-önce, saf slug, açık uzay)

```text
/hesapla                       → genel hesaplayıcı (mevcut, değişmez)
/hesapla/2020                  → Yıl hub: 2020 markaları
/hesapla/2020/bmw              → Yıl+marka hub: 2020 BMW modelleri
/hesapla/2020/bmw/520i         → Yaprak: 2020 BMW 520i güncel kasko değeri + hazır hesaplayıcı
```

- **Saf slug** (en SEO-dostu): isimden türetilir, kod URL'de görünmez.
- **Kanonik:** Her sayfa `alternates.canonical` ile kendi kanonik URL'ini bildirir.
- **Geçersiz/bulunamayan URL** (bizim link vermediğimiz): kuru 404 yerine **en yakın
  geçerli üst sayfaya GEÇİCİ (307) yönlendirme** — model yoksa `/hesapla/{yıl}/{marka}`,
  marka yoksa `/hesapla/{yıl}`, yıl yoksa `/hesapla`. **307 bilinçli tercih:** açık URL
  uzayında o araç ileride veri kazanabilir; kalıcı redirect cache'lenip yeniden keşfi
  engellerdi.
- **Çözülebilen ama kanonik-olmayan biçim** (araç VAR, slug biçimi farklı — büyük/küçük
  harf, çakışma soneki): kanonik adrese **KALICI (308 / `permanentRedirect`) yönlendirme**,
  ki Google sıralama sinyallerini kanonik URL'de toplasın.
  (Not: spec'in ilk sürümü her ikisi için "301/308" diyordu; uygulama sırasında ayrıştırıldı —
  kanonik=kalıcı, bulunamayan=geçici.)

## Backend — Katalog Okuma Uçları (yeni, `model_years` kaynaklı)

Mevcut uçlar (değişmez): `/years`, `/years/{year}/brands`,
`/years/{year}/brands/{brand}/models`, `POST /calculate`.

Yeni uçlar (hepsi salt-okunur, slug'ları backend üretir):

- `GET /catalog/{year}` → `[{ code, name, slug }]` — o yılın markaları (yıl hub için).
- `GET /catalog/{year}/{brandSlug}` → `[{ code, name, slug }]` — o yıl+markanın modelleri
  (yıl+marka hub için); `brandSlug`'ı backend koda çözer.
- `GET /catalog/{year}/{brandSlug}/{modelSlug}` → tek çağrıda yaprağın ihtiyacı olan her şey:
  ```json
  {
    "year": 2020,
    "brand": { "code": 13, "name": "BMW", "slug": "bmw" },
    "model": { "code": 520, "name": "520I", "slug": "520i" },
    "current_price": 1650000,
    "price_valid_from": "2026-06-01", "price_valid_to": "2026-06-30",
    "years": [2018, 2019, 2020, 2021],         // bu modelin var olduğu tüm yıllar
    "canonical": { "brandSlug": "bmw", "modelSlug": "520i" }
  }
  ```
  Bulunamazsa 404. `years` doğrudan `model_years`'tan; "diğer yıllar" linkleri bundan üretilir.
- `GET /catalog/{year}/urls` → `[{ brandSlug, modelSlug }]` — o yılın tüm geçerli çiftleri
  (sitemap üretimi için; `model_years`'tan).

**Slug üretimi (Go):** küçük harf; Türkçe sadeleştir (`ç→c, ğ→g, ı→i, ö→o, ş→s, ü→u`);
alfanümerik olmayan → `-`; baş/son `-` kırp; ardışık `-` tekille.
**Çakışma:** aynı kapsamda iki isim aynı slug'a düşerse koda göre artan sırada ilki kanonik,
sonrakilere kod eki (`520i-<code>`). Kanonik slug response'ta döner; frontend onu kullanır.

**Yeni store metotları:** `BrandsWithSlug(year)`, `ModelsWithSlug(year, brand)`,
`ResolveBrand(year, brandSlug)`, `ResolveModel(year, brand, modelSlug)`,
`ModelYears(brand, model) []int`, `YearPairs(year)`. Slug eşleme: isimleri Go tarafında
slugify edip karşılaştırma (per-yıl listeler ~5k satır; ISR cache'lediği için maliyet önemsiz).

## Sayfa İçerikleri

### Yaprak (`/hesapla/{year}/{brand}/{model}`) — ISR, server-render

- `<h1>`: **"{Yıl} {Marka} {Model} Güncel Kasko Değeri"** (örn. "2020 BMW 520i Güncel Kasko Değeri").
- **Resmî TSB güncel değeri** — rakam HTML'de görünür; geçerlilik dönemi ("Haziran 2026 listesi").
- **Hazır hesaplayıcı** (mevcut hesaplayıcı bileşeni, URL'den marka/model/yıl dolu). Kullanıcı
  tramer ekleyip "Hesapla"ya basar; **hesaplama her zaman canlı** (mevcut `calculate()`).
- Modele/yıla özel kısa açıklama (şablon; metin tonu kullanıcıyla netleştirilecek).
- **İç linkler:** `years`'tan üretilen *aynı modelin diğer yılları* + *aynı yıl-markanın diğer
  modelleri*. Tümü gerçek satırlardan → 404 yok.
- **Breadcrumb:** Ana sayfa › 2020 › BMW › 520i.

### Yıl+marka hub (`/hesapla/{year}/{brand}`) — statik

- `<h1>`: "{Yıl} {Marka} Modelleri ve Güncel Kasko Değerleri".
- O yıl-markanın tüm modelleri (katalogdan), her biri yaprağa link. Breadcrumb + kısa açıklama.

### Yıl hub (`/hesapla/{year}`) — statik

- `<h1>`: "{Yıl} Model Araçların Güncel Kasko Değeri".
- O yılın tüm markaları (katalogdan), her biri yıl+marka hub'ına link. Breadcrumb + kısa açıklama.

## Hesaplayıcı ↔ URL Senkronizasyonu

İnteraktif `/hesapla` ile programmatic yapraklar **tek bileşende** birleşir: aynı hesaplayıcı,
URL'den dolar ve seçime göre URL'ini günceller.

- **Tam araç seçilince** (yıl+marka+model) adres çubuğu kanonik yaprağa geçer:
  `/hesapla/2020/bmw/520i`. Tam sayfa yenileme değil, **shallow** güncelleme
  (`history.replaceState` / `router.replace`). Sayfa interaktif kalır.
- **Eksik seçimde** (yalnız yıl, veya yıl+marka) URL **`/hesapla` kalır** — `/hesapla/2020`
  zaten gerçek bir hub sayfası olduğundan, yarı-seçili durumu oraya yazmak adresi gösterilenle
  çelişkili yapardı. Adres her zaman gösterilen şeyi doğru anlatmalı.
- **"Hesapla" URL'i değiştirmez.** Araç URL'i sayfayı tanımlar; hesaplama canlı/client-side.
- **Tramerler URL'e yazılmaz** (SEO duplicate + gizlilik + uzunluk). İstenirse ileride açık
  "sonucu paylaş" butonu query param üretir, ama canonical temiz araç yoluna işaret eder.
- Paylaşılan/yeniden yüklenen yaprak URL'i server-render gelir (değer + SEO içeriği + dolu
  hesaplayıcı) — seçerek ulaşılan hâlle tutarlı.

## Server-Side Veri Çekme

Sayfalar sunucuda render olduğundan Next.js sunucusu backend'i **iç ağ adresinden** çağırır.
`lib/api.ts`'e taban-seçici: sunucuda `process.env.API_INTERNAL_URL`
(örn. `http://backend:8080`), tarayıcıda mevcut `NEXT_PUBLIC_API_URL`.
`docker-compose.yml`'de frontend'e `API_INTERNAL_URL` runtime env eklenir.

## Render & Cache (ISR)

- **Hub sayfaları (~1.900 + 21):** `generateStaticParams` ile build'de statik.
- **Yaprak sayfaları (~108.870):** `generateStaticParams` boş; `dynamicParams = true` ile
  ilk istekte üretilip cache'lenir (ISR; `.next/cache`).
- **Tazeleme:** `revalidate` = 1 gün (zaman-tabanlı emniyet).
- **Komutla temizleme:** Yeni TSB ayı yüklenince (`make migrate-build` sonrası) token korumalı
  `/api/revalidate` route'u `revalidateTag` ile ilgili ayın sayfalarını anında tazeler.

## Sitemap & robots

- >50.000 URL → **`generateSitemaps` ile yıla bölünmüş** sitemap'ler + otomatik index.
- Her yıl sitemap'i `GET /catalog/{year}/urls`'ten beslenir (model_years kaynaklı) → sadece
  gerçek araçlar; 404 URL içermez. Sitemap route'u da ISR ile günlük tazelenir.
- Mevcut `app/sitemap.ts` (`/`, `/hesapla`) korunur; araç sitemap'leri eklenir.
- `app/robots.ts` sitemap index'i işaret eder.

## Yapısal Veri (JSON-LD)

- **Yaprak:** `Vehicle`/`Product` (ad = "{Yıl} {Marka} {Model}", `offers` = güncel değer/TRY)
  + `BreadcrumbList`. Mevcut `components/JsonLd.tsx` kullanılır.
- **Hub'lar:** `BreadcrumbList` (+ gerekirse `ItemList`).

## Planlanan Dosya Değişiklikleri

**Backend (tramerli-backend):**
- `internal/db/store.go` — yeni katalog/slug/years sorguları.
- `internal/domain/slug.go` (veya `internal/api`) — Türkçe slugify + çakışma kuralı.
- `internal/api/handlers.go` — `/catalog/...` route'ları.
- İlgili `_test.go` dosyaları.

**Frontend (tramerli-frontend):**
- `lib/api.ts` — server/tarayıcı taban seçimi + katalog istemci fonksiyonları.
- `app/hesapla/[year]/page.tsx` — yıl hub.
- `app/hesapla/[year]/[brand]/page.tsx` — yıl+marka hub.
- `app/hesapla/[year]/[brand]/[model]/page.tsx` — yaprak (ISR, metadata + canonical + JSON-LD).
- `components/VehicleCalculator.tsx` — paylaşılan hesaplayıcı (mevcut `VehicleSelect`/
  `TramerRows`/`ResultCard` parçalarını sarar): URL'den başlangıç aracını okur, tam seçimde
  URL'i shallow senkronlar. Hem `/hesapla` hem yapraklar bunu kullanır.
- `app/hesapla/page.tsx` — mevcut satır-içi mantık `VehicleCalculator`'a taşınır (URL sync kazanır).
- `components/Breadcrumbs.tsx` — breadcrumb.
- `app/hesapla/[year]/sitemap.ts` (`generateSitemaps`) — yıl başına sitemap.
- `app/api/revalidate/route.ts` — komutla tazeleme (token korumalı).
- `app/robots.ts` — sitemap index referansı.
- `docker-compose.yml` — frontend'e `API_INTERNAL_URL`.

## Test Stratejisi

- **Backend birim:** slugify (Türkçe karakter, çakışma soneki); slug→kod çözüm
  (bulundu/bulunamadı/çakışma); `ModelYears`/`YearPairs` doğru satırları döner mi.
- **Frontend birim/bileşen:** yaprak değeri + hazır hesaplayıcıyı render ediyor mu; breadcrumb
  ve iç linkler katalogdan doğru üretiliyor mu.
- **Davranış:** geçersiz URL → en yakın geçerli üst sayfaya yönlendirme; kanonik doğru.
- Mevcut Go test + Vitest/RTL altyapısı.

## Riskler & Kabul Edilen Ödünler

- **Thin-content:** Yapraklar şablon. Azaltım: canlı hesaplayıcı (işlevsel sayfa) + iç
  linkleme + her sayfada benzersiz değer + modele özel açıklama. Search Console'dan izlenir.
- **Google tarama bütçesi:** 108k sayfa hemen indekslenmez; yeni domain yavaş taranır
  (yöntemden bağımsız Google sınırı). Hub'lar + sitemap keşfi en üst düzeye çıkarır.
- **ISR cache tek konteyner filesystem'inde** — yeniden yaratılınca sıfırlanır (yeniden üretilir).
  Çoklu sunucu → paylaşımlı cache handler (ayrı iş).

## Başarı Ölçütü

- 3–6 ay içinde Search Console'da araç sayfalarının indekslenmesi ve uzun-kuyruk araç
  aramalarında gösterim/tıklama alması.
- Yapraklardaki hesaplayıcıdan dönüşüm (hesaplama yapılması).
