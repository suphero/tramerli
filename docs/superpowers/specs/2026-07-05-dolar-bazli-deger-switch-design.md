# Dolar Bazlı Değer: Deflatör Switch + Leaf ₺/$ Grafiği — Tasarım

**Tarih:** 2026-07-05
**Durum:** Onaylandı (implementasyon planları öncesi)
**Kapsam:** Tek spec, dört plan. **Plan 1:** FX ingest + `fx_index` tablosu + backfill
(`tramerli-ingest` + D1 migration). **Plan 2:** takılabilir deflatör — `searchVehicles`
basis parametresi. **Plan 3:** 2 yeni USD preset sayfası + `Enflasyon | USD` switch
(liste katmanı). **Plan 4:** leaf `ValueChart` ₺/$ birim toggle'ı.
**Not:** EUR kapsam dışı (kullanıcı kararı — yalnız USD). Reel-₺ leaf çizgisi v1'de yok.

## Problem

"Reel değerini en iyi koruyan / kaybeden araçlar" ekranları değer korumasını yalnızca **TÜİK
genel TÜFE** merceğinden ölçüyor. Türk kullanıcı çoğu zaman dolar cinsinden düşünür: nominal
lira fiyatı artmış bir araç, dolar bazında ciddi değer kaybetmiş olabilir. Site bu merceği
sunmuyor ve tek bir aracın TSB değerinin zaman içinde dolarda nasıl eridiğini gösteren bir
çizelge yok.

## İlkeler (kullanıcıyla netleşen kararlar)

1. **Yalnız USD.** EUR kapsam dışı bırakıldı. Switch iki durumlu: `Enflasyon | USD`.
2. **Ayrı indekslenebilir sayfalar.** USD görünümleri client toggle değil, kendi slug'ı olan
   crawlable sayfalardır (mevcut iki enflasyon sayfası slug'larını korur; iki yeni USD sayfası
   eklenir). "Dolar bazında değer kaybı" kendi arama niyetidir.
3. **Deflatör bir mercektir, yeni bir sıralama DEĞİL (kritik).** Sabit 12 aylık pencerede
   `baseStart/baseEnd` çarpanı tüm satırlarda **aynı sabittir**; SQL zaten ham nominal orana
   göre sıralar. Dolayısıyla USD "koruyan/kaybeden" sayfaları enflasyon sayfalarıyla **aynı
   araçları aynı sırada** listeler. USD yalnızca (a) gösterilen yüzdeyi ve (b) anlatıyı
   değiştirir: `nominal ₺ +%22` olan bir araç `USD −%18` olabilir. Bu kontrast ürün içgörüsüdür.
   USD'nin görsel olarak **farklı bir şekil** çizdiği tek yer leaf grafiğidir (Plan 4).
4. **Dürüstlük guardrail'i korunur.** USD kopyası da "TSB kasko referans değeri; piyasa satış
   fiyatı değildir" ilkesini taşır. USD değeri = TSB ₺ değerinin, her ayın (kasko belirleme
   dönemi) TCMB USD/TRY kuruyla dolara çevrilmiş hâli.
5. **Güncel değer kolonu ₺ kalır.** USD sayfalarında da "Güncel değer" resmî TSB ₺ sayısıdır
   (leaf link ₺-önceliklidir); USD yalnızca değişim kolonunda ve leaf toggle'ında görünür.
6. **Fail-soft (crash yok).** USD basis'te hiç fx verisi yoksa liste sayfası mevcut boş-sonuç
   mesajını gösterir — enflasyon'a **DÜŞMEZ** (dolar başlıklı bir sayfada TÜFE göstermek
   yanıltıcı olur). Leaf grafiğinde fx'i eksik dönem noktaları atlanır; hiç fx yoksa `$`
   toggle'ı gizlenir.

## Veri kaynağı & seri kararı

- **Kaynak:** EVDS (TCMB) — mevcut `cpi_index` enrichment'iyle aynı sağlayıcı, ROADMAP veri
  kaynağı kararının içinde (ilan scraping'i değil). Marka/dürüstlük ilkeleriyle uyumlu.
- **Seri:** TCMB USD/TRY **satış**, aylık. Tam seri kimliği (`TP.DK.USD.S.YTL` ailesi) ve
  toplulaştırma implementasyonda EVDS'e karşı doğrulanır.
- **Bir periyodun "döviz günü" = ay, tek gün değil.** `insurance_prices`'ta her fiyat ayın
  1'inden sonraki ayın 1'ine geçerlidir (ör. `202605` → `2026-05-01`…`2026-06-01`, tüm Mayıs);
  TSB listesi aylık yayınlanır. Yani "belirleme tarihi" gün değil takvim ayıdır.
- **Toplulaştırma:** aylık **ortalama** (`aggregationTypes=avg`) — fiyat tüm ay geçerli olduğu
  için hiçbir tek gün "belirleme günü" değildir; ortalama "o ay dolarda ne ederdi"nin en temsili
  ve tekil volatil güne/tatile takılmayan sayısıdır. 12-ay penceresinin iki ucu da avg-to-avg
  karşılaştırılır. (CPI `last` kullanıyor; 12-ay penceresinde avg↔last farkı büyük ölçüde
  sadeleşir.) **Sonradan değiştirilebilir (kullanıcı kararı 2026-07-05):** literal belirleme
  tarihi istenirse "ayın 1'i → en yakın TCMB iş günü" kuralına geçilir; ay-sonu (`last`) de
  seçenek. Basit bir toplulaştırma parametresi olarak bırakılır.

---

## Plan 1 — FX ingest + `fx_index` + backfill

### D1 şema (`tramerli/d1/migrations/0009_fx_index.sql`)

```sql
CREATE TABLE fx_index (
  period INTEGER PRIMARY KEY,   -- YYYYMM
  usd    REAL NOT NULL          -- aylık USD/TRY
);
```

Lokal dev seed: `tramerli/d1/seed/sql/05b_fx_index.sql` (backfill'den üretilir).

### Ingest (`tramerli-ingest/src/fx.ts` — `cpi.ts` klonu)

- `parseEVDS` zaten generiktir (seriesField parametreli) → yeniden kullanılır.
- `fetchFx(key, startDate, endDate): Promise<FxRow[]>` — USD serisini çeker (`frequency=5`,
  `aggregationTypes=avg`). `FxRow = { period: number; usd: number }`.
- `upsertFx(db, rows): Promise<number>` — **append-only**, `INSERT ... ON CONFLICT(period) DO
  NOTHING` (CPI ile aynı: yerleşmiş ay finaldir, günlük refetch penceresi eskiyi ezmez).
- Cron `run.ts` + `/all` backfill yoluna eklenir (mevcut CPI akışının yanına). Backfill:
  ~75 ay (2020-04 → bugün).
- Testler: `fx.test.ts` — parse (EVDS JSON → FxRow), upsert idempotency (ikinci kez 0 değişim).

## Plan 2 — Takılabilir deflatör (`searchVehicles` basis)

### `lib/presets.ts`

- `FinderPreset`'e `basis?: "enflasyon" | "usd"` alanı (varsayılan/eksik = `"enflasyon"`).
- Mevcut iki reel preset açıkça `basis: "enflasyon"`.
- İki yeni preset (Plan 3'te kopya ile birlikte tanımlanır).

### `lib/db.ts`

- `SearchFilters`'a `basis` eklenir (default `"enflasyon"`).
- `fxIndex(db, period): Promise<number | null>` — `cpiIndex` ikizi (`SELECT usd FROM fx_index`).
- `latestCommonPeriod` USD için genelleştirilir: basis'e göre `EXISTS ... cpi_index` yerine
  `fx_index` kontrol edilir (USD'de pEnd = fiyat+fx'in ortak en güncel dönemi).
- Retention dalı basis'e göre `baseStart/baseEnd` çarpanını seçer:
  - enflasyon → `cpiStart/cpiEnd`
  - usd → `usdStart/usdEnd`
  - `change = ratio * (baseStart/baseEnd) − 1` (formül şekli aynı). `realChange` alanı artık
    "seçili basis'e göre değişim" anlamına gelir (isim korunur; ORDER BY nominal orana göre
    kaldığından sıralama değişmez — İlke #3).
  - Herhangi bir base indeksi yoksa `[]` (fail-soft; sayfa boş-sonuç mesajı gösterir ama
    UI enflasyon'a düşürmez — enflasyon sayfası zaten ayrı slug).
- Testler: `db`/`catalog-service` — usd basis ile `realChange` matematiği, enflasyon ile
  regresyon (mevcut değerler değişmemeli), fx-yok → `[]`.

### `lib/api.ts` + `/api` search route

- Browser `searchVehicles` ve route handler'a `basis` parametresi geçirilir (pagination
  "Daha fazla göster" seçili basis'i korur).

## Plan 3 — USD preset sayfaları + `Enflasyon | USD` switch

### Yeni preset'ler (`lib/presets.ts`)

| yön | slug | basis |
|---|---|---|
| koruyan | `dolar-bazinda-deger-koruyan-araclar` | usd |
| kaybeden | `dolar-bazinda-deger-kaybeden-araclar` | usd |

Her biri kendi `title` / `description` / `h1` / `menuTitle` / `menuDesc` / `intro`. Örnek
(koruyan): *"TSB kasko değerinin her ayın TCMB USD/TRY kuruyla dolara çevrilmiş hâline göre son
12 ayda en az değer kaybeden araçlar. Kasko referansıdır, piyasa satış fiyatı değildir."*
`crossRef` mevcut reel↔yaş desenini bozmaz; USD sayfaları enflasyon eşine "aynı liste, enflasyon
merceğiyle" tek cümleyle bağlanır (switch bunu görsel olarak da verir).

`PRESET_SLUGS` üzerinden `/bul` hub menüsü + sitemap otomatik kapsar. Hub'da USD sayfaları reel
ailesi altında ikinci satır olarak gruplanır (menü şişmesin diye — final review detayı).

### Switch bileşeni (`components/BasisSwitch.tsx`)

- Segmented control `Enflasyon | USD`; her seçenek kardeş slug'a `<Link>` (crawlable, instant).
- **Yönü korur:** koruyan sayfadayken koruyan bazlar arası, kaybeden'de kaybeden bazları arası.
- Aktif basis vurgulu; `aria-current`. Preset tablosundan (yön+basis→slug) türetilir.

### `components/FinderResultList.tsx`

- Hardcoded `"reel"` etiketi basis'e göre parametrelenir: enflasyon → `reel −%12`,
  usd → `USD −%18`. İkincil satır her iki basis'te `nom ₺ +%22` (nominal ₺ değişimi).
- Güncel değer kolonu ₺ kalır (İlke #5).
- Testler: usd basis'te doğru etiket + iki-satır kontrast.

### `app/bul/[slug]/page.tsx`

- `basis` header notu + disclaimer basis'e göre metinlenir (USD: TCMB kuru; enflasyon: TÜFE).
- `BasisSwitch` header'a eklenir. `searchVehicles({ sort, basis, ... })` basis'i geçirir.
- Testler: `page.test.tsx` — USD slug render, switch varlığı, doğru disclaimer.

### OG (`app/api/og` + `lib/og/preset-card`)

- Preset kartı basis-farkında: USD sayfalarında `$` etiketli başlık/damga
  ("Kaynak: TSB kasko + TCMB USD/TRY"). Test: usd label.

## Plan 4 — Leaf `ValueChart` ₺/$ birim toggle

### Veri akışı

- Leaf server component (`app/hesapla/[year]/[brand]/[model]/page.tsx`) `fx_index`'i okur
  (`getFxMap()` — ~75 satır, tamamı; `lib/catalog.ts` + `lib/db.ts` `fxAll()`), `fxByPeriod`
  map'ini `ValueChart`'a prop geçirir.

### `components/ValueChart.tsx`

- `unit: "try" | "usd"` state + küçük segmented toggle (`₺ | $`).
- USD görünümü: her `period` için `price / fxByPeriod[period]` (tramerli çizgisi de dönüşür);
  Y ekseni `$…`, tooltip/tablo `formatUsd` ile. Eksik fx dönemi → o nokta atlanır (`connectNulls`).
- `fxByPeriod` tamamen boşsa `$` toggle'ı hiç render edilmez (İlke #6 ile tutarlı).
- Varsayılan `try` (toggle'a dokunmayan için davranış birebir aynı kalır).
- `paddedYDomain` birim-agnostiktir (dönüştürülmüş değerlerle çağrılır).
- Testler: ₺→$ dönüşüm doğruluğu, eksik-fx atlama, varsayılan ₺ regresyonu.

### `lib/format.ts`

- `formatUsd(value): string` — tr-TR gruplaması, `$` ile (ör. `$12.500`). Test: format.test.ts.

---

## Test & sıralama

- **Sıra:** Plan 1 (veri var olmalı) → Plan 2 (sorgu) → Plan 3 (liste+switch) → Plan 4 (leaf).
  Plan 1 D1'e `fx_index` doldurmadan uygulama okuması anlamsız (fail-soft yine de crash etmez).
- **İki repo:** `tramerli-ingest` (FX fetch) + `tramerli` (geri kalan her şey), aynı D1'i paylaşır.
- Proje test-first: her plan kendi vitest kapsamıyla gelir (yukarıda plan-içi listelendi).

## Kapsam dışı (v1)

- EUR (kullanıcı kararı).
- Leaf grafiğinde reel-₺ (enflasyon-düzeltmeli) çizgisi — trim.
- USD için ayrı yaş-bazlı preset'ler (yalnız reel/12-ay ailesi USD alır).
- ROADMAP Faz C (COICOP oto alt-endeksi) — bağımsız iş.
