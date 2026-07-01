# Faz 2-C — Hub Zenginleştirme — Tasarım

**Tarih:** 2026-07-01
**Durum:** Onay bekliyor (implementasyon planı öncesi)
**Görsel önizleme:** [2026-07-01-hub-zenginlestirme-mockup.html](2026-07-01-hub-zenginlestirme-mockup.html) — ana sayfa girişi + yıl hub + marka hub.

## Problem

En büyük yapısal SEO bahsi programmatic `/hesapla/...` ağacı. Ama ara düğümler — **yıl hub'ı**
(`/hesapla/[yıl]`) ve **marka hub'ı** (`/hesapla/[yıl]/[marka]`) — şu an çok ince: breadcrumb + H1
+ çıplak chip listesi, hiç metin/sayı yok. Bu hem bu sayfaların kendi rank'ini sınırlıyor hem de
ağacın crawl/iç-link gücünü zayıflatıyor. Ayrıca ana sayfadan hub ağacına **top-down giriş yok**
(hızlı form direkt leaf'e gidiyor), yani yüksek-otoriteli ana sayfadan hub'lara iç-link akmıyor.

## Stratejik bağ

- **En büyük bahsi besler**, sıfır scope riski, tamamen on-site.
- **Cevap-önce:** ana sayfa giriş bloğu hero/form'un *altına* (ödül, bariyer değil).
- **TSB çıpalı + tazelik damgası:** her hub'da dönem damgası (TSB listesi aylık).
- **Marka avantajı / iç linkleme:** hub ↔ `/bul` preset çapraz linkleri (Araç Bulucu ile bağ).

## Amaç

Yıl ve marka hub'larını **değer sayıları + giriş metni + güçlü iç linkleme** ile zenginleştir;
ana sayfaya hub ağacına **top-down giriş** (yıl + popüler marka) ekle. Tüm ağır iş backend'de
(küçük aggregate uçları), Worker'a yük binmez.

## Kapsam dışı (YAGNI)

- **Popülerlik metriği** (gerçek satış/talep verisi) — yok; "popüler markalar" v1'de küratörlü sabit
  liste (TÜİK hacim verisi ayrı iş, ROADMAP'te).
- Rereranking / yeni sıralama mantığı — hub'lar mevcut sırayı korur (marka adı / değer).
- Leaf (model) sayfasına dokunulmaz.
- Sitemap — **zaten hub URL'lerini içeriyor** (`app/hesapla/sitemap.ts`: yıl + marka hub + leaf),
  değişiklik yok.

## Kararlar (onaylı yön)

1. **İki backend aggregate ucu** (filtresiz → in-memory cache + 24s TTL, preset cache deseniyle):
   - `GET /catalog/{yıl}/summary` → yıl düzeyi özet.
   - `GET /catalog/{yıl}/{marka}/summary` → marka düzeyi özet + modeller (fiyatlı).
2. **Yıl hub'ı** (`/hesapla/[yıl]`): değer-aralığı kutusu + giriş metni + marka grid (korunur) +
   `/bul` çapraz linkleri + açıklama/kaynak.
3. **Marka hub'ı** (`/hesapla/[yıl]/[marka]`): değer-aralığı kutusu (aralık + en uygun/en yüksek) +
   giriş + **model listesi artık fiyat gösterir** (çıplak chip → model + güncel TSB değeri satırı,
   leaf'e link) + `/bul` çapraz link + açıklama/kaynak.
4. **Ana sayfa giriş bloğu** (yeni): hero/form altında "Yıla göz at" (**tüm yıllar**) + "Markalar"
   (en güncel yılın **tüm markaları**; ilk ~12 görünür, "Tümünü gör" kalanını açar — hepsi DOM'da,
   crawlable). Yıl → yıl hub'ı, marka → en güncel yıl marka hub'ı.

## Mimari

### Backend (`tramerli-backend`)

**Store (`internal/db/store.go`):**
- `YearSummary(ctx, year) (YearSummary, error)` → `{MinPrice, MaxPrice int64; BrandCount, ModelCount int; ValidFrom, ValidTo string}`.
  Tek aggregate sorgu: yılın en güncel period'undaki `insurance_prices` üzerinden `MIN/MAX(price)`,
  `COUNT(DISTINCT brand_code)`, `COUNT(*)` + dönem. **Period index'i kullanır.**
- `BrandModelsWithPrice(ctx, year, brandCode) ([]ModelPrice, validFrom, validTo, error)` →
  her model `{Code, Name, Price}` (yılın en güncel period'unda). Tek sorgu (`models ⨝ insurance_prices`).

**Handler (`internal/api/`):**
- `GET /catalog/{year}/summary` → `YearSummary` JSON (`{min_price, max_price, brand_count, model_count, valid_from, valid_to}`).
- `GET /catalog/{year}/{brand}/summary` → marka slug→code çöz (mevcut `catalogModels` deseni), modelleri
  fiyatıyla + `slugMaps` ile model slug'ları → `{models:[{code,name,slug,price}], valid_from, valid_to}`.
  Frontend aralığı + en uygun/en yüksek'i bu listeden türetir.
- **Cache:** ikisi de filtresiz → preset cache mantığını uygula (process-ömrü + 24s TTL, deploy'da
  tazelenir). Ayrı cache map'leri (`year` ve `year:brand` anahtarlı).

### Frontend (`tramerli-frontend`)

- **`lib/catalog.ts`:** `getYearSummary(year)`, `getBrandSummary(year, brandSlug)` istemcileri
  (mevcut `get<T>` deseni; `?? null`).
- **`app/hesapla/[year]/page.tsx`:** stat box (`getYearSummary`), giriş metni, `/bul` çapraz link
  pill'leri, açıklama/kaynak. Marka grid korunur. `force-dynamic` (mevcut).
- **`app/hesapla/[year]/[brand]/page.tsx`:** stat box, giriş, **fiyatlı model listesi**
  (`getBrandSummary` → `components/HubModelList.tsx`, satır = model + `formatCurrency(price)` + leaf link),
  `/bul` çapraz link, açıklama/kaynak. `force-dynamic`.
- **Ana sayfa girişi:** `components/BrowseByYear.tsx` — server tarafı `getCatalogYears()` (tüm yıllar)
  + `getCatalogBrands(enGüncelYıl)` (tüm markalar) çeker, hepsini render eder (crawlable). Markalar ilk
  ~12 görünür; **"Tümünü gör"** istemci toggle'ı kalanını açar (tümü DOM'da, kalanı `hidden` sınıfıyla —
  Araç Bulucu'daki show-more deseni). Yıl → `/hesapla/[yıl]`, marka → `/hesapla/[enGüncelYıl]/[marka]`.
  Landing'de hero/form **altına** eklenir (cevap-önce: ödül konumu).

### SEO / iç linkleme

- Hub'lar zaten sitemap'te (değişiklik yok). Zenginleştirme rank'i güçlendirir.
- Yeni iç-link akışı: **ana sayfa → yıl hub → marka hub → leaf** (top-down) + hub ↔ `/bul` (yatay).
- `ItemList` JSON-LD marka hub'ında (fiyatlı model listesi) — zengin sonuç.

## Veri akışı

```
/hesapla/2020         → getYearSummary(2020) → /catalog/2020/summary (cache) → stat box
/hesapla/2020/toyota  → getBrandSummary(2020,'toyota') → /catalog/2020/toyota/summary (cache)
                        → fiyatlı model listesi + aralık/en-uygun/en-yüksek (türetilmiş)
ana sayfa             → getCatalogYears() → "Yıla göz at" blok
```

## Hata yönetimi

- Summary fetch null/başarısız → stat box'ı gizle, sayfa yine render (mevcut grid/H1 ile). Asla 500.
- Bilinmeyen yıl/marka → mevcut `notFound()`/`redirect` davranışı korunur.
- Ana sayfa yıl listesi boş/başarısız → blok gizlenir (landing bozulmaz).

## Test

- **Backend:** `YearSummary` + `BrandModelsWithPrice` store testleri (min/max/count, fiyatlı modeller);
  `/catalog/{y}/summary` + `/catalog/{y}/{b}/summary` handler testleri (slug + cache: aynı anahtar tek sorgu).
- **Frontend:** yıl/marka hub stat box + fiyatlı liste render; `BrowseByYear` yıl linkleri href; summary
  null → stat box gizli; `ItemList` JSON-LD şekli.

## Fazlama

- **Bu spec:** summary uçları + iki hub zenginleştirme + ana sayfa giriş bloğu.
- Sonra (ROADMAP): TÜİK hacim verisiyle "popüler markalar"ı gerçek popülerliğe bağla.

## Açık noktalar

- (Çözüldü) Ana sayfa: **tüm yıllar** + **tüm markalar** (marka listesi ilk ~12 görünür + "Tümünü gör"
  kalanını açar). Küratörlü liste yok; her yıl ve marka crawlable link.
- "Tümünü gör" öncesi kaç marka görünsün? Öneri ~12 (implementasyonda ayarlanabilir).
