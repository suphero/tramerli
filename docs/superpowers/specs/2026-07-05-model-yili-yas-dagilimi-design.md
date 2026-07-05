# Araç parkının yaş dağılımı — "Türkiye'de ortalama araç yaşı" (MODEL_YIL_V2)

Tarih: 2026-07-05 · Durum: onaylandı (brainstorming), plan bekliyor
ROADMAP maddesi: 🟢 Yüksek öncelik — "Araç parkının yaş dağılımı (`MODEL_YIL_V2`)".

## Amaç

Yeni bir istatistik SEO sayfası: **`/istatistikler/ortalama-arac-yasi`**. Türkiye'de trafiğe
kayıtlı araç parkının **model yılına göre dağılımını** ve buradan türetilen **ortalama araç
yaşını** gösterir. Gerçek arama niyeti ("türkiye ortalama araç yaşı", "araç park yaşı",
"kaç yıllık arabalar trafikte") + değer kaybı anlatısının doğal park bağlamı.

Stratejik çıpa: cevap önce (ortalama yaş büyük sayı), zenginleştirme (dağılım/trend/tür tablosu)
sonra ödül. Kaynak resmî (TÜİK), ücretsiz, kapısız.

## Veri gerçeği (canlı doğrulandı — `DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2`)

Portal yedeğinden (auth'suz) çekilip incelendi:

- **FREQ = A (yıllık)**, `TIME_PERIOD` = 2020, 2021, …, 2025 (6 yıllık kesit).
- **REF_AREA = TR** tekil (il kırılımı yok).
- **INDICATOR = U_MKTS** — "Motorlu Kara Taşıtları Sayısı" = **park/stok** (yeni kayıt değil).
- **ARAC_TUR** = 9 değer: `_T` (Toplam) + 1 Otomobil … 9 Traktör. Mevcut `ARAC_TUR_MAP` birebir uyar.
- **MODEL_YIL** = 44 değer: `_T` (Toplam) + açık-uçlu `1983_` ("1983 ve öncesi") + 1984…2025 tekil yıllar.
- **UNIT_MEASURE = PN** (adet), tek değerli — marka akışındaki PN/PT ayıklaması gerekmez.
- Diğer 8 boyut (`AY`, `TASIT_KAYIT`, `ARAC_YAS_GRUP`, `ARAC_RENK`, `YAKIT_TUR`,
  `ARAC_KULLANIM_TUR`, `ARAC_SILINDIR`, `MARKA`) hepsi `_Z` (atıl).
- 396 seri (9×44) × 6 gözlem = ~2.376 satır.

### İki teknik incelik (ayrı parse yolu şart)

1. **AY tuzağı:** `AY=_Z`. Mevcut aylık parser `ay.includes("_")` olanı "kümülatif dilim"
   sayıp atar → `_Z` de elenir, tüm satırlar kaybolur. Yeni parser AY filtresi UYGULAMAZ.
2. **Period formatı:** `TIME_PERIOD="2025"` (4 hane). `obsPeriodValue` "YYYY-MM" (≥7) bekler.
   Yıllık için `period = Number(yıl)` (örn. `2025`), YYYYMM DEĞİL.
3. **startPeriod yok:** Aylık bacaklar overlap penceresi kullanır; yıllık akış 6 dönem/86KB →
   `/all` çekilir, `startPeriod` geçilmez.

## Kapsam

**Bu turda (A):** standalone `/istatistikler/ortalama-arac-yasi` sayfası + tam ingest zinciri.

**Ertelendi (B):** "2015 model parkta X adet" bağlamının leaf sayfalara (`/hesapla/[yıl]/…`)
eklenmesi — değer-kaybı hesaplayıcısı (ayrı 🟡 roadmap maddesi) gelince onunla birlikte.
Veri katmanı bunu ileride besleyecek şekilde tasarlanır (aggregate park erişimi hazır olur)
ama UI dokunuşu bu turda yok.

**Karar sabitleri:** araç-türü çerçevesi = **otomobil birincil**, "tüm motorlu taşıtlar"
ikincil bağlam. Ortalama-yaş modellemesi (aşağıda) tümüyle kod tarafında; kullanıcıya kod
bırakılmaz.

## Ortalama-yaş modellemesi (saf summarizer)

`lib/model-year-stats.ts` — `lib/brand-stats.ts`/`lib/stats.ts` ailesinden, D1'e dokunmaz,
fixture'la unit-test edilir.

Girdi: bir araç türü için model-yılı satırları (tüm dönemler). Verilen dönem P (veri yılı, örn.
2025) ve model yılı `my` için:

- **Yaş** = `P − my`. Tekil yıllar (1984…P) doğrudan.
- **Açık-uçlu `1983_`:** model yılı 1983 kabul edilir → yaş = `P − 1983`. Gerçekte ≥ bu yaş
  (hafif eksik-tahmin); TÜİK'in kendi bandı, en az kötü yaklaşım. Dağılımda **"1983 ve öncesi"**
  etiketiyle ve sayfada bir dipnotla ŞEFFAF gösterilir (dürüstlük çıpası).
- **`_T` (Toplam)** ağırlıklı ortalamaya girmez; toplam park sayısı ("otomobil parkı: X adet")
  ve bütünlük kontrolü (Σ cohort ≈ `_T`, %1 tolerans → sapıyorsa uyar) için kullanılır.
- **Ortalama yaş** = `Σ(yaş·adet) / Σ(adet)` (cohort'lar, `_T` hariç).
- **Medyan yaş** da üretilir (açık-uçlu bandın çarpıttığı ortalamaya karşı dürüst ikincil
  ölçü; adet-ağırlıklı 50. persentil).

Çıktı (`ModelYearAgeSummary`):
- `latestPeriod`, `totalPark` (`_T`), `averageAge`, `medianAge`
- `yoyAgeDelta` = `averageAge(P) − averageAge(P−1)` (yönü göstermek için)
- `distribution: { modelYear:number, label:string, age:number, value:number }[]` (son dönem,
  model yılına göre sıralı; `1983_` → `label:"1983 ve öncesi"`, `modelYear:1983`) — histogram girdisi
- `ageTrend: { period:number, averageAge:number }[]` (tüm dönemler) — trend çizgisi girdisi
- `showIntegrity` bayrağı (Σ≈`_T` geçtiyse true)

Ayrıca `summarizeAgeByVehicleType(rows, latestPeriod)` → tür tablosu:
`{ vehicleType:string, label:string, averageAge:number, totalPark:number }[]`, park DESC sıralı
(otomobil, kamyonet, motosiklet… TÜİK büyüklük sırasıyla). Türkçe etiket eşlemesi `ARAC_TUR`
kodları için (`otomobil→"Otomobil"`, `kamyonet→"Kamyonet"`, …), `_T`/toplam tablo dışı
(başlıkta "tüm taşıtlar" özet satırı olarak ayrı gösterilir).

## Mimari

### 1. Ingest (`tramerli-ingest/src/`) — dördüncü boyut kalıbı

- **`tuik.ts`:**
  - `ModelYearRow = { vehicleType:string; modelYear:string; period:number; value:number }`
  - `ModelYearFlow = { dataflow:string; unitMeasure?:string }`
  - `MODEL_YEAR_FLOWS = [{ dataflow:"DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2", unitMeasure:"PN" }]`
  - `modelYearRowsFromSdmx(body, flow): ModelYearRow[]` — `brandRowsFromSdmx` iskeleti, farklar:
    AY filtresi YOK; `MODEL_YIL` boyutundan `modelYear` (id, `_T`/`1983_` DAHİL) okunur;
    `ARAC_TUR`→vehicleType (`ARAC_TUR_MAP`, eşleşmeyen atlanır, `_T`→"toplam" dahil);
    REF_AREA≠TR elenir; UNIT_MEASURE tek-değer sigortası korunur; obs period = yıl (4-hane
    doğrulama, aralık ~1980–2100), YYYYMM değil.
- **`write.ts`:** `writeModelYearStats(db, rows)` — `writeBrandStats` deseni; `INSERT OR REPLACE
  INTO model_year_stats (vehicle_type, model_year, period, value)`; `(vehicle_type,model_year,period)`
  sentinel'i (çakışma → hata).
- **`run.ts`:** `TuikLegs`'e `modelYil?:boolean`; `TuikStatus`'a `modelYears:{rows,error?}[]`;
  `legs.modelYil` dalı (marka bloğunun ikizi, izole try/catch) — fetch `startPeriod`'SUZ; run
  seviyesinde `(vehicleType,modelYear,period)` çakışma sigortası.
- **`jobs.ts`:** `tuik-model-yili` job'u, `logTuik` yeniden kullanılır. Cron **aylık**
  (`41 5 1 * *` — veri yıllık, günlük tazeleme gereksiz; idempotent, 86KB). `wrangler.jsonc`
  triggers'a aynı cron eklenir; `index.ts` zaten `JOB_BY_CRON` ile dispatch eder + `POST
  /__run/tuik-model-yili` manuel tetikler.
- **`test-support/schema.sql`:** `model_year_stats` DDL'i elle aynalanır (repo kuralı).

### 2. Şema (`tramerli/d1/migrations/`)

`0008_model_year_stats.sql` (varsa sıradaki numara — kontrol edilir):
```sql
CREATE TABLE IF NOT EXISTS model_year_stats (
  vehicle_type TEXT NOT NULL,
  model_year   TEXT NOT NULL,   -- "_T" | "1983_" | "1984".."2025"
  period       INTEGER NOT NULL, -- veri yılı (2020..2025)
  value        INTEGER NOT NULL,
  PRIMARY KEY (vehicle_type, model_year, period)
);
```
`test-support/schema.sql`'e aynalanır.

### 3. Veri katmanı (`tramerli/lib/`)

- **`db.ts`:** `modelYearStats(db)` → tüm satırlar `{vehicleType, modelYear, period, value}`;
  `modelYearLatestPeriod(db)`. (2.4k satır — küçük, tam seri trend için gerekli.)
- **`catalog.ts`:** `getModelYearStats()` — `cached()` KV + React `cache()` sarmalayıcı, tüm
  satırları döner (yıllık veri → cache çok etkili). Tipler re-export.
- Summarizer'lar `lib/model-year-stats.ts` (saf, yukarıdaki bölüm).

### 4. Sayfa & bileşenler (`tramerli/app`, `tramerli/components`)

- **`app/istatistikler/ortalama-arac-yasi/page.tsx`** — `markaya-gore-kayit/page.tsx` ikizi,
  `force-dynamic`. Yerleşim (`max-w-2xl space-y-5`):
  1. Breadcrumbs (Ana sayfa → Piyasa → Ortalama araç yaşı), `pageMetadata`, Dataset JSON-LD
     (`creator: TÜİK`, `temporalCoverage:"2020/2025"`, `isAccessibleForFree`).
  2. **Başlık kartı:** "2025'te Türkiye'de otomobilin ortalama yaşı **X,X yıl**" + YoY yön +
     "tüm motorlu taşıtlar: Y,Y yıl" ikincil satır + toplam otomobil parkı.
  3. **Dağılım histogramı** (`DistributionChart`): x = model yılı, y = adet (son dönem).
  4. **Trend çizgisi** (`AgeTrendChart`): x = yıl (2020→2025), y = ortalama yaş.
  5. **Tür tablosu:** araç türüne göre ortalama yaş + park (`summarizeAgeByVehicleType`).
  6. `1983_` bandı dipnotu; `Kaynak: TÜİK, Motorlu Kara Taşıtları · 2025`; `/hesapla` +
     kardeş istatistik sayfalarına çapraz link. Boş-veri → dashed "Veri hazırlanıyor" kartı.
- **`components/DistributionChart.tsx`** (client, recharts `BarChart`) — props `points:{label,value}[]`.
- **`components/AgeTrendChart.tsx`** (client, recharts `LineChart`) — props `points:{label,value}[]`,
  y = yıl (ondalık). (`StatsChart` period-eksenli olduğundan yeniden kullanılmaz; ikisi de küçük,
  ayrı ve odaklı tutulur.)

### 5. Kablolama

- **`app/sitemap-pages.xml/route.ts`:** yeni route elle eklenir (`markaya-gore-kayit` gibi).
- Kardeş istatistik sayfalarından (örn. `[slug]` / `markaya-gore-kayit`) uygun yerde inline
  çapraz link.

## Test stratejisi (TDD)

- **Ingest parser** (`modelYearRowsFromSdmx`): gerçek `DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2`
  gövdesinden kırpılmış fixture (birkaç ARAC_TUR × birkaç MODEL_YIL × 2 dönem). Doğrular:
  AY=`_Z` elenmez; period = yıl int; `_T`/`1983_` korunur; eşleşmeyen ARAC_TUR atlanır;
  UNIT_MEASURE tek-değer sigortası.
- **Writer** (`writeModelYearStats`): sentinel çakışma hatası + idempotent REPLACE (mevcut
  writer testlerinin deseniyle).
- **Summarizer** (`summarizeModelYearAge`, `summarizeAgeByVehicleType`): elle kurulmuş küçük
  dağılımlarla ortalama/medyan/YoY/dağılım/trend; `1983_` band davranışı; boş girdi → null;
  bütünlük bayrağı.
- **Format:** ondalık yıl gösterimi (`X,X yıl`) `lib/format.ts` mevcut yardımcılarıyla —
  gerekiyorsa küçük `formatYears` eklenir + test.
- `npm run lint`, `npm test` (tramerli) ve ingest testleri yeşil; `modelYearRowsFromSdmx`'i
  canlı 86KB gövdeye karşı bir kez elle koştur (parse sağlaması).

## YAGNI / kapsam dışı (bilinçli)

- Leaf-sayfa park bağlamı (B) — ertelendi (yukarıda).
- İl/marka kırılımlı model-yılı — veri TR-toplam + tür; kırılım yok, denenmez.
- Yakıt/renk/silindir boyutları bu akışta `_Z` — bu sayfada kullanılmaz (ayrı roadmap maddeleri).
- ISR/revalidate — bu deploy'da yok; `force-dynamic` + `cached()` KV yeterli.
