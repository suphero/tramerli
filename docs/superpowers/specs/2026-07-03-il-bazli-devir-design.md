# İl Bazlı Devir İstatistikleri: Harita + 81 İl Sayfası — Tasarım

**Tarih:** 2026-07-03
**Durum:** Onaylandı
**Kapsam:** Tek spec, iki plan. **Plan A (tramerli-ingest + migration):** il verisinin D1'e
alınması. **Plan B (tramerli frontend):** harita hub'ı + 81 il sayfası.
**İlke:** çok veri × kullanıcı dostu × SEO — niyet boyutları sayfa, keşif boyutları switch.

## Problem

TÜİK devir akışı her ay 81 ilin serisini zaten indiriyor (REF_AREA: TR + 81 NUTS-3 kodu,
fixture'da 82 değer doğrulandı) ama parser `REF_AREA=TR` filtresiyle il satırlarını atıyor.
"İstanbul ikinci el devir" gibi il+otomotiv aramalarına yüzeyimiz yok; yoğun bölgesel veri
kullanıcıya hiç gösterilmiyor.

## Plan A — Veri (tramerli-ingest + tramerli/d1)

- **Migration `0005_province_stats.sql` (tramerli reposunda, paylaşılan D1):**

```sql
CREATE TABLE province_stats (
  metric        TEXT    NOT NULL,           -- şimdilik yalnız 'devir'
  province_code TEXT    NOT NULL,           -- TÜİK REF_AREA NUTS-3 kodu (TR100...)
  period        INTEGER NOT NULL,           -- YYYYMM
  value         INTEGER NOT NULL,
  PRIMARY KEY (metric, province_code, period)
);
```

  Lokal + prod'a elle uygulanır (`wrangler d1 migrations apply` — deploy migration koşturmaz).
- **Parser (`src/tuik.ts`):** devir akışında `REF_AREA != 'TR'` satırları da üretilir —
  yalnız `ARAC_TUR = toplam` için; AY kümülatif eleme ve dönem kuralları aynen. TR satırları
  mevcut `vehicle_stats` yoluna devam eder (davranış birebir korunur). Çıktı tipine
  `provinceRows: { code, period, value }[]` eklenir (ya da ayrı saf fonksiyon —
  plan karar verir; mevcut testler DEĞİŞMEDEN geçmelidir).
- **Yazım (`src/write.ts`):** `writeProvinceStats` — `INSERT OR REPLACE`, chunked
  (PARAM_LIMIT deseni). Çakışma sentineli: distinct (code, period) sayısı satır sayısına
  eşit değilse yazmadan önce throw (vehicle_stats örneğiyle aynı).
- **Koşu (`src/run.ts`):** TÜİK adımının içinde; il yazımı ayrı try/catch'te (il hatası TR
  toplamlarını düşürmez). Status'a `provinceRows` sayısı eklenir.
- **Backfill:** deploy sonrası `POST /__run` (Bearer RUN_TOKEN) — akış zaten tüm dönemleri
  döndürüyor; beklenen hacim ≈ 81 il × dönem sayısı (fixture ~90 dönem ⇒ ~7-8k satır).
  Prod satır sayısı sorguyla doğrulanır ve rapora yazılır.
- **Ölçek notu:** aylık artış +81 satır; ek index gerekmez (PK yeterli: sorgular
  metric+code prefix'i ya da metric+period taraması — 81×N tablo küçük).

## Plan B — Frontend

### `lib/provinces.ts` (statik 81 kayıt)

- `type Province = { code: string; name: string; slug: string }` — kod TÜİK REF_AREA,
  ad fixture'daki resmî ad, slug ASCII ("İstanbul"→"istanbul", "Şanlıurfa"→"sanliurfa";
  mevcut `slugify` yeniden kullanılır). `PROVINCES` (ada göre sıralı), `provinceBySlug`,
  `provinceByCode` map'leri. Kaynak: fixture'daki 81 ad+kod — plan, listeyi fixture'dan
  üreten tek seferlik komut içerir; test 81 benzersiz slug + bilinen örnekleri pinler.

### Sorgular

- `lib/db.ts`: `provinceSeries(db, code)` → `StatPoint[]` (metric='devir', period ASC);
  `provinceSnapshot(db)` → son İKİ dönemin tüm il satırları `{ code, period, value }[]`
  (harita: mutlak değer + MoM tek sorguda türetilir); `provinceLatestPeriod(db)`.
- `lib/catalog.ts`: `getProvinceSeries(code)` cached() il başına;
  `getProvinceSnapshot()` cached() tek anahtar; TTL `CATALOG_TTL_SECONDS`.

### Harita: `components/TurkeyMap.tsx` (client, yalnız hub'da lazy)

- SVG path'leri gömülü `components/turkey-map-paths.ts` (üretimi aşağıda). viewBox sabit;
  `next/dynamic` ile lazy — hedef <100KB.
- **İki mod switch'i (segmented, mevcut buton dili):** `[Devir sayısı | Aylık değişim]`.
  Mutlak: tek ton koyuluk skalası (quantile, 5 kademe, navy tonları). Değişim: diverging
  kırmızı(−)↔yeşil(+) skala, %0 nötr gri. Renk skalası açıklaması (legend) haritanın altında.
- **Etkileşim — "tık = seç" (mobil-öncelikli):** dokunma/tıklama sayfaya ATLAMAZ; haritanın
  altındaki **seçim kartını** doldurur: il adı + son ay değeri + MoM% + "→ {İl} sayfası"
  Link'i. Desktop'ta hover aynı kartı önizler (ayrı tooltip yok — tek bileşen, iki tetik).
  Seçili il path'i vurgulanır (stroke).
- **A11y/SEO harita-bağımsız:** harita `aria-hidden` dekoratif katman; navigasyon ve içerik
  alttaki arama + tabloda. Ekran okuyucu için haritanın yerine sr-only özet cümle.

### Hub bölümü (mevcut `/istatistikler/ikinci-el-devir` sayfasına eklenir)

- Kırılım tablosunun altına yeni bölüm: **"İllere göre devir"** — TurkeyMap + seçim kartı +
  **il arama kutusu** (client, yazarken filtreler) + 81 ilin sıralanabilir tablosu
  (İl | Son ay | Aylık değişim% | → linki). Tablo server-render (SEO 81 linki burada görür);
  arama/sıralama client enhancement. Veri yoksa bölüm görünmez.

### İl sayfaları: `/istatistikler/ikinci-el-devir/[il]` (force-dynamic, 81 adet)

- `provinceBySlug` yoksa `notFound()`. H1: `"{İl} ikinci el araç devir istatistikleri"`;
  title: `"{İl} İkinci El Araç Devir İstatistikleri | Tramerli"`; description il adıyla
  şablonlu; intro: son ay değeri + Türkiye payı (`il / TR toplamı`, formatSignedPercent
  DEĞİL — pay %, `formatPercent`).
- Gövde: başlık rakamı + MoM/YoY (mevcut `summarizeStats` yeniden kullanılır), `StatsChart`
  serisi (36 ay), "Türkiye toplamındaki payı: %X" satırı, hub'a dönüş + `/bul` çapraz linki.
- Dataset JSON-LD: mevcut şablon + `spatialCoverage: { "@type": "Place", name: il }`,
  `isAccessibleForFree: true`.
- Breadcrumb: Ana sayfa → Piyasa → İkinci el devir → {İl}.
- Sitemap: 81 URL `PROVINCES`'tan (`/sitemap-pages.xml`, priority 0.6).

### SVG üretimi (tek seferlik script — Plan B'nin ilk task'i)

- `scripts/build-turkey-map.mjs`: Natural Earth 10m admin-1 (kamu malı) GeoJSON'ından
  Türkiye illerini alır → mapshaper (npx) ile sadeleştirir (hedef <100KB) → Mercator
  projeksiyonla path string'lerine çevirir → `components/turkey-map-paths.ts` üretir
  (`{ code, name, d }[]`).
- **Eşleme riski (bilinçli görev):** NE il adları ↔ TÜİK adları normalizasyonla (tr-TR
  lower, aksan) eşlenir; bilinen istisnalar elle override (örn. İçel→Mersin,
  Afyon→Afyonkarahisar). Script TAM 81 eşleşme assert eder; eksik/fazlayı isim listesiyle
  yazdırıp exit 1. Üretilen dosya commit'lenir (script tekrar koşulmak zorunda değil);
  görsel checkpoint: harita render screenshot'ı AÇILIP kontrol edilir (kıyı hatları,
  eksik il, yamuk projeksiyon).

## Hata yönetimi

- Snapshot boş / tek dönem → hub bölümü gizlenir (MoM modu: önceki dönem yoksa switch
  yalnız mutlak modu gösterir).
- İl serisi boş → il sayfasında mevcut "Veri hazırlanıyor" boş durumu (istatistik sayfası
  deseni). Sitemap yine 81 URL üretir (veri gecikmesi sayfayı 404 yapmaz).
- Ingest il adımı hatası TR yazımını engellemez (ayrı try/catch, status'ta görünür).

## Test

- Ingest: fixture'dan il satırı üretimi (82 REF_AREA→81 il; TR hariç; kümülatif AY eleme;
  İstanbul TR100 için fixture'dan pinlenmiş dönem+değer), sentinel, mevcut testler bozulmadan.
- Frontend: provinces (81 benzersiz slug + örnek pinler); db/catalog sorguları (test seed'ine
  0005 şeması — test şema yükleyicileri zaten tüm migration'ları okuyor); TurkeyMap (mod
  switch renk sınıfları, seçim kartı davranışı, sr-only özet); hub bölümü (tablo 81 satır +
  link'ler, veri yokken gizli); il sayfası (H1/JSON-LD/pay satırı/notFound); sitemap 81 URL.
- Görsel checkpoint'ler: harita (desktop+mobil viewport), il sayfası, hub bölümü.

## Açık noktalar

- (yok — mobil davranış, renk skalaları ve URL hiyerarşisi kullanıcıyla netleşti.)
