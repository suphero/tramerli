# Tramerli — Aylık Değer-Zaman Grafiği + Programatik SEO Zenginleştirme (Faz 2-B)

**Tarih:** 2026-06-26
**Durum:** Taslak (onay bekliyor)
**Repolar:** tramerli-backend (Go) + tramerli-frontend (Next.js)
**Domain:** tramerli.com · Marka: **Tramerli**

**Bağımlılık:** Kurumsal redesign + rehber içeriği main'e merge edildi; bu iş güncel main üstüne kurulur. Cross-repo: backend ve frontend değişiklikleri birlikte sevk edilir (önce backend deploy → sonra frontend).

## Amaç

Aracın değerinin zaman içindeki seyrini ve tramerin etkisini gösteren bir **aylık değer-zaman grafiği** eklemek: TSB kasko değerinin aydan aya seyri (tramersiz) ve kullanıcının girdiği tramerlerin **oluştukları aylardan itibaren** değeri basamaklı düşürmesi (tramerli). Grafik hem güçlü bir kullanıcı-deneyimi öğesi hem de programatik sayfalarda **benzersiz, ince-içerik-karşıtı** SEO içeriğidir.

## Kapsam

**Dahil:**
- Backend: aylık fiyat geçmişi endpoint'i (cache'lenebilir) + `/calculate`'in aylık tramerli seriyle genişletilmesi + domain seri fonksiyonu + store + testler.
- Frontend: `ValueChart` (özel inline SVG + erişilebilir/SEO veri tablosu), veri client'ları, `VehicleCalculator` + interaktif `/hesapla` + programatik sayfa entegrasyonu.
- Programatik sayfada **freshness damgası** + **benzersiz şablon-paragraf** (ucuz SEO, bundle).

**Kapsam dışı (YAGNI / sonraki):**
- Tramer-oranı statik tablosu, hub zenginleştirme (Faz 2-C), gerçek-zamanlı (tuş-vuruşu) tramerli güncelleme (tramerli seri "Hesapla"da gelir).

**Bağımlılık eklenir:** `recharts` (React 19 uyumlu sürüm) — interaktif çizgi grafiği (hover/tooltip) için.

## Mimari — B-hibrit (değerleme matematiği yalnız backend'de)

Mevcut durum: tramer hesabı tamamen backend'de (`/calculate` → `domain.Calculate`); frontend yalnız (tarih, tutar) gönderir ve sonucu gösterir. Bu korunur — formül frontend'e kopyalanmaz (drift yok).

- **Cache'lenebilir `GET /catalog/{yıl}/{marka}/{model}/prices`** → aylık **tramersiz** seri. Programatik sayfada **SSR** → tramersiz grafik ilk HTML'de + SEO. Tramer girdisi yok → cache'lenebilir (mevcut catalog fetch deseni gibi, `revalidate: 86400`, `tags: [catalog-<yıl>]`).
- **`/calculate` genişletilir:** response'a `monthly: [{period, tramersiz, tramerli}]` eklenir. Kullanıcı "Hesapla"ya basınca tramerli overlay grafiğe düşer. Backend, aylık fiyatlara kümülatif tramer oranını ay-ay uygular.
- **Frontend yalnız çizer:** `ValueChart` iki diziyi (tramersiz geçmiş + tramerli seri) plot eder; değerleme formülü içermez.

## Backend Tasarımı (tramerli-backend, Go)

### Store (`internal/db/store.go`)
Yeni metot:
```go
// MonthPrice is one published monthly price with its window.
type MonthPrice struct {
    Period    string `json:"period"`     // valid_from, YYYY-MM-DD
    Price     int64  `json:"price"`
    ValidFrom string `json:"valid_from"` // YYYY-MM-DD
    ValidTo   string `json:"valid_to"`   // YYYY-MM-DD (half-open)
}
// PriceHistory returns all published monthly prices for this model-year, ascending by period.
func (s *Store) PriceHistory(ctx, brand, model, year int) ([]MonthPrice, error)
```
SQL: `SELECT price, valid_from, valid_to FROM insurance_prices WHERE brand_code=$1 AND model_code=$2 AND year=$3 ORDER BY period ASC`. `Period := ValidFrom`.

### Domain (`internal/domain/calc.go`)
Yeni saf fonksiyon (mevcut `Calculate` aynen korunur):
```go
type MonthPrice struct { Period string; Price int64; ValidTo string }
type DatedTramer struct { Date string; PriceAtDate int64; Amount int64 } // Date = tramer tarihi YYYY-MM-DD
type MonthValue struct { Period string `json:"period"`; Tramersiz int64 `json:"tramersiz"`; Tramerli int64 `json:"tramerli"` }

// CalculateSeries: her ay için tramersiz=price; tramerli = round(price * (1 - clamp(cumRatio,0..1))).
// cumRatio(m) = Σ (t.Amount / t.PriceAtDate) for tramers with t.Date < m.ValidTo  (PriceAtDate>0).
func CalculateSeries(history []MonthPrice, tramers []DatedTramer) []MonthValue
```
- Bir tramer, `t.Date < m.ValidTo` olan her ay m'yi etkiler (yani tramer ayından itibaren tüm sonraki aylar). Böylece: aynı ay birden fazla tramer → oranları toplanır; farklı aylar → her biri kendi ayından itibaren devreye girer. `cumRatio>1 → 1` clamp; `tramerli<0 → 0`. `PriceAtDate<=0` olan tramer atlanır (mevcut Calculate ile tutarlı).
- **Tutarlılık invariantı (test):** en son ayın tramerli'si = mevcut `value_with_tramer` (aynı current price + toplam oran). Bu, FE/BE drift'i imkânsız kılar.

### Handlers (`internal/api/handlers.go`, `catalog.go`)
- `Querier` arayüzüne `PriceHistory(...)` eklenir.
- **Yeni `GET /catalog/{year}/{brand}/{model}/prices`** (`catalog.go`, `catalogPrices`): marka/model slug çözümü (mevcut `catalogVehicle` deseni), `PriceHistory` → `[]MonthPrice` JSON. Yok/boş → `404`.
- **`/calculate` genişletme:** handler `PriceHistory(year, brand, model)` çeker, her req tramerini `{Date, PriceAtDate (zaten çözülüyor), Amount}` `DatedTramer`'a map'ler, `CalculateSeries` çağırır; `calcResponse`'a `Monthly []domain.MonthValue \`json:"monthly"\`` ekler. Tramer yoksa `monthly` tramersiz=tramerli (düz amortisman).
- **Route:** `NewRouter`'a `mux.HandleFunc("GET /catalog/{year}/{brand}/{model}/prices", h.catalogPrices)` (Go 1.22 ServeMux daha spesifik path'i seçer; `/catalog/{year}/{brand}/{model}` ile çakışmaz).
- CORS mevcut `withCORS` ile korunur (env-tabanlı origin).

### Backend testleri
- `domain`: `CalculateSeries` — tek tramer (sonraki aylar düşer), aynı ay çoklu (oranlar toplanır), farklı ay çoklu (basamaklı), `cumRatio>1` clamp, `PriceAtDate<=0` atlama, ve **son-ay == Calculate.value_with_tramer** invariantı.
- `store`: `PriceHistory` (sıra + window alanları) — mevcut store test deseni.
- `api`: `catalogPrices` (200 + JSON şekli, 404), `/calculate` `monthly` alanı (mevcut handler testine ek).

## Frontend Tasarımı (tramerli-frontend)

### Veri (`lib/catalog.ts`, `lib/api.ts`)
- `lib/catalog.ts`: `getPriceHistory(year, brandSlug, modelSlug): Promise<MonthPrice[]>` (server/SSR, mevcut `get<T>` deseni + `tags:[catalog-<yıl>]`). Tip: `MonthPrice = { period, price, valid_from, valid_to }`.
- `lib/api.ts`: `getPriceHistory(year, brandSlug, modelSlug): Promise<MonthPrice[]>` (client). `CalcResult` tipine `monthly?: MonthValue[]` eklenir; `MonthValue = { period, tramersiz, tramerli }`.

### `ValueChart` (`components/ValueChart.tsx`) — `"use client"`
- Props: `{ history: MonthPrice[]; series?: MonthValue[] }`. `series` (tramerli) varsa ikinci çizgi; yoksa yalnız tramersiz.
- **Recharts** ile interaktif çizgi grafiği: `ResponsiveContainer` + `LineChart` + iki `Line` (tramersiz `--primary`, tramerli `--gold`) + `XAxis` (ay/yıl) + `YAxis` (₺, kısaltılmış) + `CartesianGrid` + özel **`Tooltip`** (hover/dokunma → dönem · tramersiz ₺ · varsa tramerli ₺). Renkler tema token'larından okunur (CSS değişkeni / sabit hex eşlemesi).
- **Veri tablosu (SSR/SEO çıpası):** grafiğin altında her zaman görünür bir `<table>` (dönem · tramersiz değer · [tramerli]). `ValueChart` bir client bileşeni olsa da Next ilk render'da statik JSX'i **SSR HTML'e** koyar; Recharts grafiği hydrate'te dolar, **ama tablo ham HTML'de bulunur** → SEO benzersiz içeriği + no-JS/SR erişimi tablodan gelir. (Grafik görseli SEO'ya bağlı değil; içerik tablodadır.)
- `history.length < 2` → komponent hiçbir şey render etmez (boş/güvenli).
- Recharts'ın eksen/tooltip metinleri Türkçe (₺ ve ay/yıl `lib/format` ile biçimlenir).

### Entegrasyon
- **Programatik sayfa** (`app/hesapla/[year]/[brand]/[model]/page.tsx`): SSR'da `getPriceHistory` çekilir; `<VehicleCalculator priceHistory={history} />` prop'u verilir → tramersiz `ValueChart` ilk HTML'de. Fetch hata/boşsa grafik atlanır (sayfa çalışır).
- **`VehicleCalculator`** (`components/VehicleCalculator.tsx`): yeni opsiyonel `priceHistory` prop'u. `calculate` sonucu geldiğinde `result.monthly`'yi `ValueChart`'a `series` olarak geçirir (tramerli overlay). `priceHistory` yoksa (interaktif yol) client-fetch eder.
- **İnteraktif `/hesapla`** (`app/hesapla/page.tsx`): araç seçilince `getPriceHistory` client-fetch; `ValueChart` render; "Hesapla" sonrası `result.monthly` overlay.

### Ek SEO (bundle) — programatik sayfa
- **Freshness damgası:** değer kutusunun yanında/altında "TSB {Ay Yıl} dönemi · güncel" (`price_valid_from`'dan `formatMonthYear`). Mevcut `formatPriceValidity` kullanılır.
- **Benzersiz şablon-paragraf:** H1 altına model+değer+dönem enjekte eden bir cümle, örn: "{yıl} {marka} {model} için güncel TSB kasko referans değeri {değer}; {dönem} dönemine aittir. Tramer kaydınızı girerek tramer etkisini ve değerin aylara göre seyrini görebilirsiniz." (Her sayfada veriyle değişir → benzersiz.)

## Veri Akışı

1. Programatik sayfa SSR: `getVehicle` (mevcut) + `getPriceHistory` → tramersiz `ValueChart` + freshness + benzersiz paragraf HTML'de.
2. Kullanıcı tramer girip "Hesapla": `calculate` → `result.monthly` → tramerli overlay grafiğe düşer.
3. İnteraktif `/hesapla`: araç seçimi → client `getPriceHistory` → grafik; "Hesapla" → overlay.

## Hata / Boş Durumlar
- `/prices` 404 veya `<2` nokta → grafik gizli (sayfa/akış çalışmaya devam eder).
- Tramer tarihi en eski veriden önce → mevcut backend davranışı (earliest price + warning) korunur; seri de earliest'e dayanır.
- `cumRatio>1` → 0'a clamp (mevcut Calculate ile birebir).

## SEO
- Programatik sayfada SSR tramersiz grafik **veri tablosu** + freshness + benzersiz paragraf = **sayfa başına benzersiz içerik** (ince-içerik panzehiri). Mevcut Product/Breadcrumb JSON-LD korunur.

## Test Etkisi
- **Backend:** yukarıdaki domain/store/api testleri (`go test ./...` yeşil).
- **Frontend:** `ValueChart` — **veri tablosunu** assert et (Recharts `ResponsiveContainer` jsdom'da 0 genişlik verir; SVG'ye değil tabloya güven; gerekirse `ResponsiveContainer`'ı mock'la ya da sabit genişlik ver), boş-durum (`<2` nokta → render yok); `getPriceHistory` client mock; `VehicleCalculator` `priceHistory` prop → tablo render + `result.monthly` overlay tablosu; programatik sayfa SSR'da tablo/freshness/paragraf. `calculate` mock'larına `monthly` eklenir. Mevcut testler korunur; `npm run test` + `npm run build` yeşil (recharts React 19 uyumlu sürüm).

## Erişilebilirlik
- Ana erişim çıpası **görünür veri tablosu** (SR + no-JS için tam içerik). Recharts grafiğinde `accessibilityLayer` açık (klavye gezinme). Renk-bağımsız ayrım (tramerli çizgi farklı stil/işaretli). Kontrast: tramersiz/tramerli/gold token'ları AA.
