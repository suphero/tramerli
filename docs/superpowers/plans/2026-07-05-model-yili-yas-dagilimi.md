# Araç parkının yaş dağılımı (MODEL_YIL_V2) — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** TÜİK araç parkını model yılına göre işleyen bir ingest zinciri + `/istatistikler/ortalama-arac-yasi` istatistik sayfası (dağılım histogramı, ortalama-yaş trendi, tür tablosu) eklemek.

**Architecture:** İki repo. `tramerli-ingest` yeni bir yıllık SDMX akışını (`DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2`) parse edip `model_year_stats` D1 tablosuna yazar (mevcut tr/il/marka registry desenine paralel dördüncü boyut). `tramerli` bu tabloyu `force-dynamic` bir sayfada okur; saf summarizer ortalama/medyan yaşı ve dağılımı türetir.

**Tech Stack:** TypeScript, Cloudflare Workers/D1, Next.js 16 (App Router), recharts, Vitest + RTL, SDMX-JSON.

## Global Constraints

- Kullanıcıya yönelik tüm metin **Türkçe** (tr-TR).
- Veri kaynağı yalnız **TÜİK** `DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2` (yıllık, TR toplam, park/stok, `U_MKTS`).
- Sayfa `export const dynamic = "force-dynamic"` (bu deploy'da ISR yok); D1 hatası boş-veri kartına düşer, 500 vermez.
- Araç-türü çerçevesi = **otomobil birincil**, "tüm motorlu taşıtlar" ikincil.
- Açık-uçlu `1983_` bandı = model yılı **1983** (yaş hesabı), etiket **"1983 ve öncesi"**, sayfada dipnotla şeffaf.
- Ortalama yaş = `Σ(yaş·adet)/Σ(adet)`, `_T` (Toplam) cohort'a girmez.
- Yeni migration numarası: **`0008_model_year_stats.sql`**.
- Yıllık akış `/all` çekilir — `startPeriod` penceresi **geçilmez**.
- Commit ritmi aşağıda gösterilir; bu oturumda commit **kullanıcı onayına ertelenir** (harness politikası) — her task'ta değişiklik stage'lenir, commit sona bırakılır.

**Repo kökleri:** `tramerli-ingest/` (ingest), `tramerli/` (frontend). Yollar ilgili repo köküne görelidir.

---

## Task 1: Ingest parser — `modelYearRowsFromSdmx` + gerçek fixture

**Repo:** `tramerli-ingest`

**Files:**
- Create: `test-support/fixtures/tuik-model-yil.json` (canlı portal yanıtı; scratchpad'de `model_yil.json` olarak hazır)
- Modify: `src/tuik.ts` (yeni tip + registry + obs yıl işleyici + parse fn)
- Test: `src/tuik.test.ts` (yeni describe bloğu)

**Interfaces:**
- Produces: `type ModelYearRow = { vehicleType: string; modelYear: string; period: number; value: number }`; `type ModelYearFlow = { dataflow: string; unitMeasure?: string }`; `const MODEL_YEAR_FLOWS: ModelYearFlow[]`; `function modelYearRowsFromSdmx(body: string, flow: ModelYearFlow): ModelYearRow[]`.

- [ ] **Step 1: Fixture'ı yerine koy**

```bash
cp /private/tmp/claude-501/-Users-suphero-Projects-suphero-tramerli/2ea94875-dedd-46e3-ad11-dcbce8d09b0e/scratchpad/model_yil.json \
   test-support/fixtures/tuik-model-yil.json
# Doğrula: data.structure.dimensions.series içerir, ~86KB
node -e "const d=require('./test-support/fixtures/tuik-model-yil.json'); console.log(d.data.structure.dimensions.series.length, 'series dims')"
```
Expected: `14 series dims`

- [ ] **Step 2: Failing test yaz** (`src/tuik.test.ts` sonuna ekle; dosya başındaki import bloğuna `modelYearRowsFromSdmx, MODEL_YEAR_FLOWS` ekle ve fixture'ı yükle)

```ts
const modelYil = readFileSync("test-support/fixtures/tuik-model-yil.json", "utf8");
const modelYearFlow = MODEL_YEAR_FLOWS[0];

describe("modelYearRowsFromSdmx — MODEL_YIL_V2 (yıllık park, gerçek fixture)", () => {
  const rows = modelYearRowsFromSdmx(modelYil, modelYearFlow);

  it("AY=_Z elenmez — satır üretir (9 ARAC_TUR × 44 MODEL_YIL boyutu var)", () => {
    expect(rows.length).toBeGreaterThan(300);
  });

  it("period = yıl (YYYY int, YYYYMM değil): tüm period'lar 2020..2025 aralığında", () => {
    for (const r of rows) expect(r.period).toBeGreaterThanOrEqual(2020);
    for (const r of rows) expect(r.period).toBeLessThanOrEqual(2025);
  });

  it("otomobil _T (toplam park) 2025 = 17.373.581 (canlı fixture'dan pinlendi)", () => {
    const r = rows.find((x) => x.vehicleType === "otomobil" && x.modelYear === "_T" && x.period === 2025);
    expect(r?.value).toBe(17373581);
  });

  it("otomobil 2025 model yılı 2025 = 934.389; açık band 1983_ = 284.217", () => {
    expect(rows.find((x) => x.vehicleType === "otomobil" && x.modelYear === "2025" && x.period === 2025)?.value).toBe(934389);
    expect(rows.find((x) => x.vehicleType === "otomobil" && x.modelYear === "1983_" && x.period === 2025)?.value).toBe(284217);
  });

  it("toplam _T park 2025 = 33.612.650", () => {
    expect(rows.find((x) => x.vehicleType === "toplam" && x.modelYear === "_T" && x.period === 2025)?.value).toBe(33612650);
  });

  it("model yılı 2025'in 2024 dönemi gözlemi yok (o yıl henüz yoktu) — satır üretilmez", () => {
    expect(rows.find((x) => x.vehicleType === "otomobil" && x.modelYear === "2025" && x.period === 2024)).toBeUndefined();
  });

  it("her satırda vehicleType ARAC_TUR_MAP değeri (eşleşmeyen atlanır) ve modelYear boş değil", () => {
    const valid = new Set(["toplam","otomobil","minibus","otobus","kamyonet","kamyon","motosiklet","ozel_amacli","traktor"]);
    for (const r of rows) { expect(valid.has(r.vehicleType)).toBe(true); expect(r.modelYear.length).toBeGreaterThan(0); }
  });
});
```

- [ ] **Step 3: Testi çalıştır — FAIL doğrula**

Run: `npx vitest run src/tuik.test.ts -t "modelYearRowsFromSdmx"`
Expected: FAIL — `modelYearRowsFromSdmx is not exported` / `MODEL_YEAR_FLOWS is not defined`.

- [ ] **Step 4: `src/tuik.ts`'e implementasyonu ekle** (BRAND_FLOWS bloğunun altına tip+registry; parse fonksiyonlarının yanına parse fn)

```ts
export type ModelYearRow = { vehicleType: string; modelYear: string; period: number; value: number };
export type ModelYearFlow = { dataflow: string; unitMeasure?: string };

// DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2: YILLIK (FREQ=A), TR-toplam, U_MKTS = park/stok.
// ARAC_TUR (9) × MODEL_YIL (44: _T + açık band "1983_" + 1984..2025) × TIME_PERIOD (2020..2025).
// UNIT_MEASURE tek-değerli "PN". Diğer boyutlar (AY dahil) _Z (atıl).
export const MODEL_YEAR_FLOWS: ModelYearFlow[] = [
  { dataflow: "DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2", unitMeasure: "PN" },
];

/** Yıllık gözlem → { period: YYYY, value }; geçersiz yıl/değerde null. TIME_PERIOD "YYYY"
 *  (4 hane) — obsPeriodValue'nun "YYYY-MM" varsayımından AYRI (bkz. spec, period formatı). */
function obsYearValue(
  timeVals: string[], obsIdx: string, obs: [string, ...unknown[]],
): { period: number; value: number } | null {
  const t = timeVals[Number(obsIdx)];
  if (!t || t.length !== 4) return null;
  const y = Number(t);
  if (!Number.isInteger(y) || y < 1980 || y > 2100) return null;
  const value = Number.parseInt(String(obs[0]), 10);
  if (Number.isNaN(value)) return null;
  return { period: y, value };
}

/** MODEL_YIL boyutlu YILLIK park satırlarını çıkarır (brandRowsFromSdmx'in MODEL_YIL eşi).
 *  FARKLAR (bkz. spec): AY filtresi YOK — bu akışta AY=_Z, "_" içerir ama kümülatif dilim
 *  DEĞİL (aylık parserdaki ay.includes("_") burada TÜM satırları elerdi); period = yıl;
 *  modelYear = MODEL_YIL id (_T ve açık band "1983_" DAHİL — summarizer yorumlar);
 *  vehicleType = ARAC_TUR_MAP (eşleşmeyen atlanır, _T→"toplam" dahil). REF_AREA≠TR elenir.
 *  UNIT_MEASURE tek-değer sigortası korunur (provinceRowsFromSdmx ile aynı felsefe). */
export function modelYearRowsFromSdmx(body: string, flow: ModelYearFlow): ModelYearRow[] {
  const { series, timeVals, at } = sdmxContext(body);
  const out: ModelYearRow[] = [];
  const seenUnits = new Set<string>();
  for (const [seriesKey, s] of Object.entries(series)) {
    const key = seriesKey.split(":").map(Number);
    const area = at(key, "REF_AREA");
    if (area !== null && area !== "TR") continue;                 // il/TR-dışı sızmasın
    const modelYear = at(key, "MODEL_YIL");
    if (modelYear === null) continue;                              // MODEL_YIL boyutu yoksa atla
    const tur = at(key, "ARAC_TUR");
    const vehicleType = tur === null ? "toplam" : ARAC_TUR_MAP[tur];
    if (!vehicleType) continue;                                    // eşleme dışı ARAC_TUR
    const unit = at(key, "UNIT_MEASURE");
    if (unit !== null) seenUnits.add(unit);
    if (flow.unitMeasure && unit !== null && unit !== flow.unitMeasure) continue;
    for (const [obsIdx, obs] of Object.entries(s.observations)) {
      const pv = obsYearValue(timeVals, obsIdx, obs);
      if (!pv) continue;
      out.push({ vehicleType, modelYear, period: pv.period, value: pv.value });
    }
  }
  if (!flow.unitMeasure && seenUnits.size > 1) {
    throw new Error(
      `modelYearRowsFromSdmx: UNIT_MEASURE boyutunda ${seenUnits.size} farklı değer ` +
      `(${[...seenUnits].sort().join(",")}) var ama flow.unitMeasure belirtilmemiş — boyut değişikliği sigortası`
    );
  }
  return out;
}
```

- [ ] **Step 5: Testi çalıştır — PASS doğrula**

Run: `npx vitest run src/tuik.test.ts -t "modelYearRowsFromSdmx"`
Expected: PASS (7 test).

- [ ] **Step 6: Canlı gövdeye karşı elle sağlama (parse duman testi)**

```bash
node -e "const {modelYearRowsFromSdmx,MODEL_YEAR_FLOWS}=require('./dist-or-ts'); " 2>/dev/null || \
npx tsx -e "import {readFileSync} from 'node:fs'; import {modelYearRowsFromSdmx,MODEL_YEAR_FLOWS} from './src/tuik.ts'; const r=modelYearRowsFromSdmx(readFileSync('test-support/fixtures/tuik-model-yil.json','utf8'),MODEL_YEAR_FLOWS[0]); console.log('rows',r.length,'periods',[...new Set(r.map(x=>x.period))].sort());"
```
Expected: `rows 2334 periods [2020,2021,2022,2023,2024,2025]` (satır sayısı ~2334; 2025 model yılı erken dönemlerde yok → 2376'dan az).

- [ ] **Step 7: Stage** (`git add src/tuik.ts src/tuik.test.ts test-support/fixtures/tuik-model-yil.json`)

---

## Task 2: Ingest writer — `writeModelYearStats` + schema aynası

**Repo:** `tramerli-ingest`

**Files:**
- Modify: `test-support/schema.sql` (yeni tablo DDL'i)
- Modify: `src/write.ts` (import + writer fn)
- Test: `src/write.test.ts` (yeni describe)

**Interfaces:**
- Consumes: `ModelYearRow` (Task 1).
- Produces: `function writeModelYearStats(db: D1Database, rows: ModelYearRow[]): Promise<number>`.

- [ ] **Step 1: `test-support/schema.sql` sonuna tabloyu ekle**

```sql
-- model_year_stats: araç parkı model yılına göre (DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2, yıllık).
-- Frontend d1/migrations/0008_model_year_stats.sql aynası (repo kuralı: şema elle aynalanır).
CREATE TABLE IF NOT EXISTS model_year_stats (
  vehicle_type TEXT NOT NULL,
  model_year   TEXT NOT NULL,   -- "_T" | "1983_" | "1984".."2025"
  period       INTEGER NOT NULL, -- veri yılı (2020..2025)
  value        INTEGER NOT NULL,
  PRIMARY KEY (vehicle_type, model_year, period)
);
```

- [ ] **Step 2: Failing test yaz** (`src/write.test.ts`; import satırına `writeModelYearStats` ekle)

```ts
describe("writeModelYearStats", () => {
  it("boş girdi → 0 (db'ye dokunmaz)", async () => {
    expect(await writeModelYearStats({} as never, [])).toBe(0);
  });

  it("çakışan (vehicle_type,model_year,period) → throw (db'ye yazmadan)", async () => {
    const rows = [
      { vehicleType: "otomobil", modelYear: "2020", period: 2025, value: 1 },
      { vehicleType: "otomobil", modelYear: "2020", period: 2025, value: 2 },
    ];
    await expect(writeModelYearStats({} as never, rows)).rejects.toThrow(/çakışan/);
  });

  it("satırları yazar ve idempotent REPLACE eder", async () => {
    await writeModelYearStats(D1 as never, [
      { vehicleType: "otomobil", modelYear: "_T", period: 2025, value: 17373581 },
      { vehicleType: "otomobil", modelYear: "2024", period: 2025, value: 960996 },
    ]);
    await writeModelYearStats(D1 as never, [
      { vehicleType: "otomobil", modelYear: "_T", period: 2025, value: 99 }, // REPLACE
    ]);
    const s = (D1 as never as { _sqlite: import("better-sqlite3").Database })._sqlite;
    expect(s.prepare("SELECT value FROM model_year_stats WHERE vehicle_type='otomobil' AND model_year='_T' AND period=2025").get()).toEqual({ value: 99 });
    expect(s.prepare("SELECT COUNT(*) c FROM model_year_stats").get()).toEqual({ c: 2 });
  });
});
```

- [ ] **Step 3: FAIL doğrula**

Run: `npx vitest run src/write.test.ts -t "writeModelYearStats"`
Expected: FAIL — `writeModelYearStats is not exported`.

- [ ] **Step 4: `src/write.ts`'e ekle** (import satırına `ModelYearRow`; `writeBrandStats`'ın altına)

```ts
// (dosya başındaki import'u genişlet)
import type { StatRow, ProvinceRow, BrandRow, ModelYearRow } from "./tuik";

/** MODEL_YIL boyutlu YILLIK park satırları — writeBrandStats deseninin ikizi. Sentinel
 *  (vehicle_type,model_year,period) benzersizliği; INSERT OR REPLACE (TÜİK yıllık revizyonları
 *  yansır). Hiçbir satır elenmez (_T/açık band dahil — eleme yalnız parser katmanında). */
export async function writeModelYearStats(db: D1Database, rows: ModelYearRow[]): Promise<number> {
  if (rows.length === 0) return 0;
  const keys = new Set(rows.map((r) => `${r.vehicleType}:${r.modelYear}:${r.period}`));
  if (keys.size !== rows.length) {
    throw new Error(`model_year_stats: ${rows.length - keys.size} çakışan (vehicle_type,model_year,period) anahtarı`);
  }
  await runChunked(db, "INSERT OR REPLACE INTO model_year_stats (vehicle_type, model_year, period, value)", 4,
    rows.map((r) => [r.vehicleType, r.modelYear, r.period, r.value]), "");
  return rows.length;
}
```

- [ ] **Step 5: PASS doğrula**

Run: `npx vitest run src/write.test.ts -t "writeModelYearStats"`
Expected: PASS (3 test).

- [ ] **Step 6: Stage** (`git add src/write.ts src/write.test.ts test-support/schema.sql`)

---

## Task 3: Ingest orkestrasyon + job + cron

**Repo:** `tramerli-ingest`

**Files:**
- Modify: `src/run.ts` (imports, `TuikLegs`, `TuikStatus`, `legs.modelYil` dalı, `runIngest`)
- Modify: `src/jobs.ts` (`tuik-model-yili` job + `logTuik` genişletmesi)
- Modify: `wrangler.jsonc` (yeni cron)
- Test: `src/run.test.ts`, `src/jobs.test.ts`

**Interfaces:**
- Consumes: `MODEL_YEAR_FLOWS`, `modelYearRowsFromSdmx` (Task 1), `writeModelYearStats` (Task 2).
- Produces: `TuikLegs.modelYil?: boolean`; `TuikStatus.modelYears: { rows: number; error?: string }[]`.

- [ ] **Step 1: Failing test yaz** (`src/run.test.ts` — mevcut runTuik test kurulumunu izle; deps mock'u zaten fixture döndürüyorsa modelYil bacağını fixture'a bağla. Minimal davranış testi:)

```ts
it("legs.modelYil: modelYears sonucunu doldurur (fixture park satırları yazılır)", async () => {
  // Mevcut dosyadaki runTuik test harness'ini kullan (fetch mock + makeTestD1(schema)).
  // fetchTuikFlowWithFallback mock'u MODEL_YIL dataflow'una tuik-model-yil.json döndürmeli.
  const status = await runTuik(D1 as never, depsWithModelYilFixture, { modelYil: true });
  expect(status.skipped).toBe(false);
  if (!status.skipped) {
    expect(status.modelYears.length).toBe(1);
    expect(status.modelYears[0].rows).toBeGreaterThan(300);
    expect(status.modelYears[0].error).toBeUndefined();
  }
});
```
> Not: `depsWithModelYilFixture`/mock adı, `src/run.test.ts`'teki mevcut marka/il testlerinin kullandığı fetch-mock desenini birebir izler (o dosyayı task başında oku, aynı yardımcıyı yeniden kullan). Mock, dataflow adına göre fixture seçer; `DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2` → `tuik-model-yil.json`.

- [ ] **Step 2: FAIL doğrula**

Run: `npx vitest run src/run.test.ts -t "legs.modelYil"`
Expected: FAIL — `modelYears` yok / `modelYil` legs tanınmıyor.

- [ ] **Step 3: `src/run.ts`'i güncelle**

3a. Import (satır 5-9 bloğu):
```ts
import {
  writeMonth, migratedRevision, writeVehicleStats, writeProvinceStats, writeBrandStats, writeModelYearStats,
} from "./write";
import {
  fetchTuikToken, fetchTuikFlowWithFallback, parseSdmxStats, provinceRowsFromSdmx, brandRowsFromSdmx, modelYearRowsFromSdmx,
  TUIK_FLOWS, PROVINCE_FLOWS, BRAND_FLOWS, MODEL_YEAR_FLOWS, sdmxStartPeriod, TUIK_OVERLAP_MONTHS,
  type StatRow,
} from "./tuik";
```

3b. `TuikStatus` non-skipped nesnesine alan ekle (marka `brands`'in yanına):
```ts
      // Model-yılı (MODEL_YIL boyutlu YILLIK akış) — marka bacağıyla paralel izole desen.
      modelYears: { rows: number; error?: string }[];
```

3c. `TuikLegs`:
```ts
export type TuikLegs = { tr?: boolean; il?: boolean; marka?: boolean; modelYil?: boolean };
```

3d. Marka bloğunun (satır ~192) hemen ardından yeni dal ekle:
```ts
    // Model-yılı akışı (MODEL_YEAR_FLOWS): marka bacağıyla AYNI izole try/catch. FARK: YILLIK
    // veri → startPeriod GEÇİLMEZ (tüm /all çekilir, 6 dönem/86KB). writeModelYearStats yazar.
    const modelYears: { rows: number; error?: string }[] = [];
    if (legs.modelYil) {
      for (const mf of MODEL_YEAR_FLOWS) {
        try {
          let bodyText = flowBodies.get(mf.dataflow);
          if (bodyText === undefined) {
            const { body, source } = await fetchTuikFlowWithFallback(mf.dataflow, token); // startPeriod YOK
            bodyText = JSON.stringify(body);
            flowBodies.set(mf.dataflow, bodyText);
            sources.push({ dataflow: mf.dataflow, source });
          }
          const rows = modelYearRowsFromSdmx(bodyText, mf);
          const n = await writeModelYearStats(db, rows);
          modelYears.push({ rows: n });
        } catch (e) {
          modelYears.push({ rows: 0, error: String(e) });
        }
      }
    }
```

3e. Başarı return'üne `modelYears` ekle:
```ts
    return { skipped: false, startPeriod, flows, written, maxPeriod, provinces, brands, modelYears, sources };
```

3f. Catch return'üne `modelYears: []` ekle:
```ts
    return {
      skipped: false, error: String(e), startPeriod, flows: [], written: 0, maxPeriod: null,
      provinces: [], brands: [], modelYears: [], sources: [],
    };
```

3g. `runIngest`'te birleşik çağrıya modelYil ekle:
```ts
  const tuik = await runTuik(db, deps, { tr: true, il: true, marka: true, modelYil: true });
```

- [ ] **Step 4: `src/jobs.ts`'i güncelle**

4a. `logTuik` içine (brands parçasının ardından) ekle:
```ts
  if (t.modelYears.length) parts.push(`model-yılı: ${t.modelYears.map((m) => `${m.rows}${m.error ? ` (HATA: ${m.error})` : ""}`).join(", ")}`);
```

4b. `JOBS` dizisine (tuik-marka'dan sonra) ekle:
```ts
  {
    name: "tuik-model-yili",
    cron: "41 5 1 * *",   // YILLIK veri → aylık cron yeter (idempotent, 86KB)
    run: (db, deps) => runTuik(db, deps, { modelYil: true }),
    log: (r) => logTuik("tuik-model-yili", r),
  },
```

- [ ] **Step 5: `wrangler.jsonc` crons dizisine cron ekle**

```jsonc
    "crons": ["23 5 * * *", "26 5 * * *", "29 5 * * *", "32 5 * * *", "35 5 * * *", "41 5 1 * *"]
```

- [ ] **Step 6: PASS doğrula (yeni test + regresyon)**

Run: `npx vitest run src/run.test.ts src/jobs.test.ts src/index.test.ts`
Expected: PASS (yeni modelYil testi + mevcut testler yeşil; `jobs.test.ts` iş sayısı/cron listesi assert ediyorsa 6 iş / yeni cron'a göre güncelle).

- [ ] **Step 7: Tam ingest test paketi**

Run: `npx vitest run`
Expected: tüm ingest testleri PASS.

- [ ] **Step 8: Stage** (`git add src/run.ts src/jobs.ts wrangler.jsonc src/run.test.ts src/jobs.test.ts`)

---

## Task 4: Frontend migration — `model_year_stats`

**Repo:** `tramerli`

**Files:**
- Create: `d1/migrations/0008_model_year_stats.sql`

- [ ] **Step 1: Migration dosyasını yaz**

```sql
-- Araç parkı model yılına göre (TÜİK DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2, yıllık, TR toplam).
-- tramerli-ingest/test-support/schema.sql'e aynalandı.
CREATE TABLE IF NOT EXISTS model_year_stats (
  vehicle_type TEXT NOT NULL,
  model_year   TEXT NOT NULL,   -- "_T" | "1983_" | "1984".."2025"
  period       INTEGER NOT NULL, -- veri yılı (2020..2025)
  value        INTEGER NOT NULL,
  PRIMARY KEY (vehicle_type, model_year, period)
);
```

- [ ] **Step 2: Uzak/yerel D1'e uygula (ops — çalıştırılabilirse)**

```bash
npx wrangler d1 migrations apply <DB_NAME> --local    # yerel
# prod: --remote (deploy zamanı; kullanıcı onayıyla)
```
> Not: migration adı `d1/migrations/`'ta olduğu için `wrangler d1 migrations apply` otomatik alır. DB adı `wrangler.jsonc`'tan.

- [ ] **Step 3: Stage** (`git add d1/migrations/0008_model_year_stats.sql`)

---

## Task 5: Frontend veri erişimi — `db.ts` + `catalog.ts`

**Repo:** `tramerli`

**Files:**
- Modify: `lib/db.ts` (tip + iki query fn)
- Modify: `lib/catalog.ts` (cached wrapper + re-export)
- Test: `lib/db-stats.test.ts` (schema listesine 0008 ekle + yeni testler)

**Interfaces:**
- Produces: `type ModelYearStatRow = { vehicleType: string; modelYear: string; period: number; value: number }`; `function modelYearStats(db): Promise<ModelYearStatRow[]>`; `function modelYearLatestPeriod(db): Promise<number|null>`; `const getModelYearStats: () => Promise<ModelYearStatRow[]>`.

- [ ] **Step 1: `lib/db-stats.test.ts` — schema listesine 0008 ekle**

```ts
const schema = ["0001_init.sql", "0002_idx_ip_period_year.sql", "0003_vehicle_stats.sql", "0004_idx_ip_period_covering.sql", "0005_province_stats.sql", "0006_brand_stats.sql", "0007_brand_stats_names.sql", "0008_model_year_stats.sql"]
  .map((f) => readFileSync(path.resolve(__dirname, "../d1/migrations/", f), "utf8"))
  .join("\n");
```

- [ ] **Step 2: Failing test yaz** (`lib/db-stats.test.ts`; `seed()` içine birkaç satır ekle, yeni describe)

seed()'e ekle:
```ts
    INSERT INTO model_year_stats (vehicle_type, model_year, period, value) VALUES
      ('otomobil','_T',2025,1000),('otomobil','1983_',2025,100),('otomobil','2024',2025,300),('otomobil','2025',2025,200),
      ('otomobil','_T',2024,900),('otomobil','2024',2024,250),
      ('toplam','_T',2025,2000);
```
yeni describe:
```ts
describe("modelYearStats / modelYearLatestPeriod", () => {
  it("tüm satırları period+model_year sıralı döner", async () => {
    const rows = await db.modelYearStats(D1 as never);
    expect(rows.length).toBe(7);
    expect(rows[0]).toHaveProperty("vehicleType");
    expect(rows.find((r) => r.vehicleType === "otomobil" && r.modelYear === "_T" && r.period === 2025)?.value).toBe(1000);
  });
  it("en güncel dönem 2025", async () => {
    expect(await db.modelYearLatestPeriod(D1 as never)).toBe(2025);
  });
  it("veri yoksa latestPeriod null", async () => {
    const empty = makeTestD1(schema);
    expect(await db.modelYearLatestPeriod(empty as never)).toBeNull();
  });
});
```
> `makeTestD1` zaten dosyada import edili. `D1`/`beforeEach` mevcut kurulum.

- [ ] **Step 3: FAIL doğrula**

Run: `npx vitest run lib/db-stats.test.ts -t "modelYearStats"`
Expected: FAIL — `db.modelYearStats is not a function`.

- [ ] **Step 4: `lib/db.ts`'e ekle** (brandStatsSnapshot'ın ardından; `scalarInt` zaten dosyada)

```ts
export type ModelYearStatRow = { vehicleType: string; modelYear: string; period: number; value: number };

/** Araç parkı model-yılı satırlarının TAMAMI (period+model_year ASC) — yıllık, ~2.4k satır.
 *  Trend için tam seri gerektiğinden snapshot'la sınırlanmaz (province/brand'in aksine). */
export async function modelYearStats(db: D1Database): Promise<ModelYearStatRow[]> {
  const { results } = await db
    .prepare(`SELECT vehicle_type AS vehicleType, model_year AS modelYear, period, value
              FROM model_year_stats ORDER BY period ASC, model_year ASC`)
    .all<ModelYearStatRow>();
  return results;
}

/** model_year_stats'taki en güncel veri yılı; veri yoksa null. */
export async function modelYearLatestPeriod(db: D1Database): Promise<number | null> {
  const p = await scalarInt(db, "SELECT COALESCE(MAX(period),0) AS v FROM model_year_stats");
  return p > 0 ? p : null;
}
```

- [ ] **Step 5: PASS doğrula**

Run: `npx vitest run lib/db-stats.test.ts`
Expected: PASS.

- [ ] **Step 6: `lib/catalog.ts`'e cached wrapper ekle** (getBrandStatsSnapshot'ın ardından)

```ts
export type { ModelYearStatRow } from "@/lib/db";

// Yıllık veri → cache çok etkili; tek anahtar (tek akış). Tüm satırları döner (trend için).
export const getModelYearStats = cache(async (): Promise<svcDb.ModelYearStatRow[]> => {
  return cached("model-year-stats", CATALOG_TTL_SECONDS, () => svcDb.modelYearStats(getDb()));
});
```
> catalog wrapper'ı ince (getDb+cached); ayrı unit test YOK — mantık db.ts + summarizer'da test edilir (diğer catalog wrapper'larıyla aynı desen).

- [ ] **Step 7: Stage** (`git add lib/db.ts lib/catalog.ts lib/db-stats.test.ts`)

---

## Task 6: Saf summarizer — `lib/model-year-stats.ts`

**Repo:** `tramerli`

**Files:**
- Create: `lib/model-year-stats.ts`
- Test: `lib/model-year-stats.test.ts`

**Interfaces:**
- Consumes: `ModelYearStatRow` (Task 5).
- Produces: `summarizeModelYearAge(rows, vehicleType): ModelYearAgeSummary | null`; `summarizeAgeByVehicleType(rows, latestPeriod): VehicleTypeAgeRow[]`; tipler `ModelYearAgeSummary`, `AgeDistributionPoint`, `AgeTrendPoint`, `VehicleTypeAgeRow`.

- [ ] **Step 1: Failing test yaz** (`lib/model-year-stats.test.ts`)

```ts
import { describe, it, expect } from "vitest";
import { summarizeModelYearAge, summarizeAgeByVehicleType } from "@/lib/model-year-stats";
import type { ModelYearStatRow } from "@/lib/db";

// Kurgu: otomobil, dönem 2025. cohort'lar: 2025(yaş0)=200, 2024(yaş1)=300, 1983_(yaş42)=100.
// Ortalama = (0*200+1*300+42*100)/(600) = 4500/600 = 7,5. Medyan: sıralı yaş [0,1,42],
// adet [200,300,100], toplam 600, yarı 300 → kümülatif 200(<300),500(>=300 yaş1) → 1.
const rows2025: ModelYearStatRow[] = [
  { vehicleType: "otomobil", modelYear: "_T", period: 2025, value: 600 },
  { vehicleType: "otomobil", modelYear: "2025", period: 2025, value: 200 },
  { vehicleType: "otomobil", modelYear: "2024", period: 2025, value: 300 },
  { vehicleType: "otomobil", modelYear: "1983_", period: 2025, value: 100 },
];
// Önceki dönem 2024: 2024(yaş0)=250, 1983_(yaş41)=50 → ort = (0*250+41*50)/300 = 2050/300 ≈ 6,833.
const rows2024: ModelYearStatRow[] = [
  { vehicleType: "otomobil", modelYear: "_T", period: 2024, value: 300 },
  { vehicleType: "otomobil", modelYear: "2024", period: 2024, value: 250 },
  { vehicleType: "otomobil", modelYear: "1983_", period: 2024, value: 50 },
];
const all = [...rows2024, ...rows2025];

describe("summarizeModelYearAge", () => {
  it("boş → null", () => { expect(summarizeModelYearAge([], "otomobil")).toBeNull(); });

  it("ortalama ve medyan yaş", () => {
    const s = summarizeModelYearAge(all, "otomobil")!;
    expect(s.latestPeriod).toBe(2025);
    expect(s.averageAge).toBeCloseTo(7.5, 5);
    expect(s.medianAge).toBe(1);
    expect(s.totalPark).toBe(600);
  });

  it("YoY yaş farkı (2025 ort − 2024 ort)", () => {
    const s = summarizeModelYearAge(all, "otomobil")!;
    expect(s.yoyAgeDelta).toBeCloseTo(7.5 - 2050 / 300, 5);
  });

  it("dağılım model-yılına göre sıralı, açık band '1983 ve öncesi' etiketli, yaş1983 kabul", () => {
    const s = summarizeModelYearAge(all, "otomobil")!;
    expect(s.distribution.map((d) => d.modelYear)).toEqual([1983, 2024, 2025]);
    expect(s.distribution[0].label).toBe("1983 ve öncesi");
    expect(s.distribution[0].age).toBe(42);
  });

  it("trend tüm dönemleri içerir", () => {
    const s = summarizeModelYearAge(all, "otomobil")!;
    expect(s.ageTrend.map((t) => t.period)).toEqual([2024, 2025]);
    expect(s.ageTrend[1].averageAge).toBeCloseTo(7.5, 5);
  });

  it("bütünlük: Σcohort (600) == _T (600) → showIntegrity true", () => {
    expect(summarizeModelYearAge(all, "otomobil")!.showIntegrity).toBe(true);
  });
});

describe("summarizeAgeByVehicleType", () => {
  const multi: ModelYearStatRow[] = [
    ...rows2025,
    { vehicleType: "kamyonet", modelYear: "_T", period: 2025, value: 1000 },
    { vehicleType: "kamyonet", modelYear: "2020", period: 2025, value: 1000 },
    { vehicleType: "toplam", modelYear: "_T", period: 2025, value: 1600 },
    { vehicleType: "toplam", modelYear: "2025", period: 2025, value: 1600 },
  ];
  it("türleri park DESC sıralar, 'toplam' hariç, Türkçe etiketli", () => {
    const t = summarizeAgeByVehicleType(multi, 2025);
    expect(t.map((r) => r.vehicleType)).toEqual(["kamyonet", "otomobil"]); // 1000 > 600
    expect(t[0].label).toBe("Kamyonet");
    expect(t.find((r) => r.vehicleType === "kamyonet")!.averageAge).toBeCloseTo(5, 5); // 2025-2020
  });
});
```

- [ ] **Step 2: FAIL doğrula**

Run: `npx vitest run lib/model-year-stats.test.ts`
Expected: FAIL — modül yok.

- [ ] **Step 3: `lib/model-year-stats.ts`'i yaz**

```ts
// Saf özetleyici: model_year_stats satırlarını (tüm dönemler, tüm türler) ortalama-yaş
// sayfasının ihtiyacı olan şekle çevirir — D1'e dokunmaz (lib/brand-stats.ts ailesinden).
// Ortalama/medyan yaş VERİDE gelmez; model-yılı dağılımından türetilir. Açık-uçlu "1983_"
// bandı model yılı 1983 kabul edilir (hafif eksik-tahmin; TÜİK'in kendi bandı, şeffaf gösterilir).
import type { ModelYearStatRow } from "@/lib/db";

const TOTAL = "_T";
const OPEN_BUCKET = "1983_";
const OPEN_BUCKET_YEAR = 1983;
const OPEN_BUCKET_LABEL = "1983 ve öncesi";
const INTEGRITY_TOLERANCE = 0.01;

const VEHICLE_TYPE_LABELS: Record<string, string> = {
  toplam: "Tüm taşıtlar", otomobil: "Otomobil", minibus: "Minibüs", otobus: "Otobüs",
  kamyonet: "Kamyonet", kamyon: "Kamyon", motosiklet: "Motosiklet",
  ozel_amacli: "Özel amaçlı", traktor: "Traktör",
};

export type AgeDistributionPoint = { modelYear: number; label: string; age: number; value: number };
export type AgeTrendPoint = { period: number; averageAge: number };
export type ModelYearAgeSummary = {
  latestPeriod: number;
  totalPark: number | null;
  averageAge: number;
  medianAge: number;
  yoyAgeDelta: number | null;
  distribution: AgeDistributionPoint[];
  ageTrend: AgeTrendPoint[];
  showIntegrity: boolean;
};
export type VehicleTypeAgeRow = { vehicleType: string; label: string; averageAge: number; totalPark: number };

type Cohort = { age: number; value: number; year: number; label: string };

/** MODEL_YIL id → cohort yılı+etiketi; "_T" (toplam) → null (cohort değil). */
function cohortYear(modelYear: string): { year: number; label: string } | null {
  if (modelYear === TOTAL) return null;
  if (modelYear === OPEN_BUCKET) return { year: OPEN_BUCKET_YEAR, label: OPEN_BUCKET_LABEL };
  const y = Number(modelYear);
  return Number.isInteger(y) ? { year: y, label: String(y) } : null;
}

/** Verilen dönem+tür için cohort'lar (_T hariç). */
function cohortsFor(rows: ModelYearStatRow[], vehicleType: string, period: number): Cohort[] {
  const out: Cohort[] = [];
  for (const r of rows) {
    if (r.vehicleType !== vehicleType || r.period !== period) continue;
    const cy = cohortYear(r.modelYear);
    if (cy === null) continue;
    out.push({ age: period - cy.year, value: r.value, year: cy.year, label: cy.label });
  }
  return out;
}

function weightedAverageAge(cohorts: Cohort[]): number {
  const total = cohorts.reduce((s, c) => s + c.value, 0);
  if (total === 0) return 0;
  return cohorts.reduce((s, c) => s + c.age * c.value, 0) / total;
}

function weightedMedianAge(cohorts: Cohort[]): number {
  const sorted = cohorts.filter((c) => c.value > 0).sort((a, b) => a.age - b.age);
  const total = sorted.reduce((s, c) => s + c.value, 0);
  if (total === 0) return 0;
  const half = total / 2;
  let cum = 0;
  for (const c of sorted) { cum += c.value; if (cum >= half) return c.age; }
  return sorted[sorted.length - 1].age;
}

export function summarizeModelYearAge(rows: ModelYearStatRow[], vehicleType: string): ModelYearAgeSummary | null {
  const periods = [...new Set(rows.filter((r) => r.vehicleType === vehicleType).map((r) => r.period))].sort((a, b) => a - b);
  if (periods.length === 0) return null;
  const latestPeriod = periods[periods.length - 1];

  const latestCohorts = cohortsFor(rows, vehicleType, latestPeriod);
  if (latestCohorts.length === 0) return null;

  const averageAge = weightedAverageAge(latestCohorts);
  const medianAge = weightedMedianAge(latestCohorts);

  const totalRow = rows.find((r) => r.vehicleType === vehicleType && r.period === latestPeriod && r.modelYear === TOTAL);
  const totalPark = totalRow ? totalRow.value : null;

  const cohortSum = latestCohorts.reduce((s, c) => s + c.value, 0);
  const showIntegrity = totalPark !== null && totalPark > 0
    ? Math.abs(cohortSum - totalPark) / totalPark <= INTEGRITY_TOLERANCE
    : false;

  const prevPeriod = periods[periods.length - 2];
  const yoyAgeDelta = prevPeriod !== undefined
    ? averageAge - weightedAverageAge(cohortsFor(rows, vehicleType, prevPeriod))
    : null;

  const distribution: AgeDistributionPoint[] = latestCohorts
    .map((c) => ({ modelYear: c.year, label: c.label, age: c.age, value: c.value }))
    .sort((a, b) => a.modelYear - b.modelYear);

  const ageTrend: AgeTrendPoint[] = periods.map((p) => ({ period: p, averageAge: weightedAverageAge(cohortsFor(rows, vehicleType, p)) }));

  return { latestPeriod, totalPark, averageAge, medianAge, yoyAgeDelta, distribution, ageTrend, showIntegrity };
}

/** Son dönemde her araç türünün ortalama yaşı + parkı, park DESC ("toplam" hariç — başlıkta
 *  ayrı gösterilir). */
export function summarizeAgeByVehicleType(rows: ModelYearStatRow[], latestPeriod: number): VehicleTypeAgeRow[] {
  const types = [...new Set(rows.filter((r) => r.period === latestPeriod).map((r) => r.vehicleType))];
  const out: VehicleTypeAgeRow[] = [];
  for (const vt of types) {
    if (vt === "toplam") continue;
    const cohorts = cohortsFor(rows, vt, latestPeriod);
    if (cohorts.length === 0) continue;
    const totalRow = rows.find((r) => r.vehicleType === vt && r.period === latestPeriod && r.modelYear === TOTAL);
    out.push({
      vehicleType: vt,
      label: VEHICLE_TYPE_LABELS[vt] ?? vt,
      averageAge: weightedAverageAge(cohorts),
      totalPark: totalRow ? totalRow.value : cohorts.reduce((s, c) => s + c.value, 0),
    });
  }
  return out.sort((a, b) => b.totalPark - a.totalPark);
}
```

- [ ] **Step 4: PASS doğrula**

Run: `npx vitest run lib/model-year-stats.test.ts`
Expected: PASS.

- [ ] **Step 5: Stage** (`git add lib/model-year-stats.ts lib/model-year-stats.test.ts`)

---

## Task 7: Format yardımcısı — `formatDecimal1`

**Repo:** `tramerli`

**Files:**
- Modify: `lib/format.ts`
- Test: `lib/format.test.ts`

**Interfaces:**
- Produces: `function formatDecimal1(value: number): string` (tr-TR, 1 ondalık; örn. `14.32 → "14,3"`).

- [ ] **Step 1: Failing test yaz** (`lib/format.test.ts` sonuna)

```ts
import { formatDecimal1 } from "@/lib/format";
it("formatDecimal1: tek ondalık tr-TR", () => {
  expect(formatDecimal1(14.32)).toBe("14,3");
  expect(formatDecimal1(7.5)).toBe("7,5");
  expect(formatDecimal1(10)).toBe("10,0");
});
```
> Not: dosyanın mevcut import satırına `formatDecimal1` ekle (ayrı import yerine).

- [ ] **Step 2: FAIL doğrula**

Run: `npx vitest run lib/format.test.ts -t "formatDecimal1"`
Expected: FAIL — export yok.

- [ ] **Step 3: `lib/format.ts`'e ekle** (formatNumber'ın ardından)

```ts
const oneDecimal = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Tek ondalıklı sayı (tr-TR), örn. 14.32 -> "14,3" — ortalama yaş gibi ondalıklar için. */
export function formatDecimal1(value: number): string {
  return oneDecimal.format(value);
}
```

- [ ] **Step 4: PASS doğrula**

Run: `npx vitest run lib/format.test.ts -t "formatDecimal1"`
Expected: PASS.

- [ ] **Step 5: Stage** (`git add lib/format.ts lib/format.test.ts`)

---

## Task 8: Grafik bileşenleri — `DistributionChart`, `AgeTrendChart`

**Repo:** `tramerli`

**Files:**
- Create: `components/DistributionChart.tsx`, `components/AgeTrendChart.tsx`
- Test: `components/DistributionChart.test.tsx`, `components/AgeTrendChart.test.tsx`

**Interfaces:**
- Produces: `DistributionChart({ points, label })` — `points: { label: string; value: number }[]`; `AgeTrendChart({ points, label })` — `points: { label: string; value: number }[]`.

- [ ] **Step 1: Failing testler yaz** (StatsChart.test.tsx desenini birebir izle)

`components/DistributionChart.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { DistributionChart } from "@/components/DistributionChart";

const points = Array.from({ length: 10 }, (_, i) => ({ label: String(2016 + i), value: 1000 + i * 100 }));

it("renders an accessible region", () => {
  render(<DistributionChart points={points} label="Model yılı dağılımı" />);
  expect(screen.getByRole("region", { name: /model yılı dağılımı/i })).toBeInTheDocument();
});
it("returns nothing for fewer than 2 points", () => {
  const { container } = render(<DistributionChart points={[{ label: "2025", value: 1 }]} label="x" />);
  expect(container).toBeEmptyDOMElement();
});
```

`components/AgeTrendChart.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { AgeTrendChart } from "@/components/AgeTrendChart";

const points = [{ label: "2020", value: 13.1 }, { label: "2021", value: 13.4 }, { label: "2022", value: 13.8 }];

it("renders an accessible region", () => {
  render(<AgeTrendChart points={points} label="Ortalama yaş trendi" />);
  expect(screen.getByRole("region", { name: /ortalama yaş trendi/i })).toBeInTheDocument();
});
it("returns nothing for fewer than 2 points", () => {
  const { container } = render(<AgeTrendChart points={[{ label: "2025", value: 14 }]} label="x" />);
  expect(container).toBeEmptyDOMElement();
});
```

- [ ] **Step 2: FAIL doğrula**

Run: `npx vitest run components/DistributionChart.test.tsx components/AgeTrendChart.test.tsx`
Expected: FAIL — bileşenler yok.

- [ ] **Step 3: `components/DistributionChart.tsx`**

```tsx
"use client";

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { formatNumber } from "@/lib/format";

export type DistributionPoint = { label: string; value: number };

type TooltipProps = { active?: boolean; payload?: Array<{ value?: unknown }>; label?: unknown };

function DistTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{String(label)}</div>
      <div className="tabular-nums">{formatNumber(Number(payload[0].value))} adet</div>
    </div>
  );
}

/** Model yılına göre araç sayısı (histogram) — StatsChart'ın dağılım kardeşi. */
export function DistributionChart({ points, label }: { points: DistributionPoint[]; label: string }) {
  if (!points || points.length < 2) return null;
  return (
    <section aria-label={label} className="mt-5">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} minTickGap={12} />
            <YAxis tickFormatter={(v: number) => formatNumber(v)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={64} />
            <Tooltip content={<DistTooltip />} cursor={{ fill: "var(--muted)" }} />
            <Bar dataKey="value" name={label} fill="var(--primary)" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
```

- [ ] **Step 4: `components/AgeTrendChart.tsx`**

```tsx
"use client";

import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { formatDecimal1 } from "@/lib/format";

export type AgeTrendPoint = { label: string; value: number };

type TooltipProps = { active?: boolean; payload?: Array<{ value?: unknown }>; label?: unknown };

function TrendTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{String(label)}</div>
      <div className="tabular-nums">{formatDecimal1(Number(payload[0].value))} yıl</div>
    </div>
  );
}

/** Yıllara göre ortalama araç yaşı (çizgi). */
export function AgeTrendChart({ points, label }: { points: AgeTrendPoint[]; label: string }) {
  if (!points || points.length < 2) return null;
  return (
    <section aria-label={label} className="mt-5">
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} minTickGap={12} />
            <YAxis tickFormatter={(v: number) => formatDecimal1(v)} domain={["dataMin - 1", "dataMax + 1"]} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={44} />
            <Tooltip content={<TrendTooltip />} cursor={{ stroke: "var(--muted)" }} />
            <Line type="monotone" dataKey="value" name={label} stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
```

- [ ] **Step 5: PASS doğrula**

Run: `npx vitest run components/DistributionChart.test.tsx components/AgeTrendChart.test.tsx`
Expected: PASS (4 test).

- [ ] **Step 6: Stage** (`git add components/DistributionChart.tsx components/AgeTrendChart.tsx components/DistributionChart.test.tsx components/AgeTrendChart.test.tsx`)

---

## Task 9: Sayfa — `/istatistikler/ortalama-arac-yasi`

**Repo:** `tramerli`

**Files:**
- Create: `app/istatistikler/ortalama-arac-yasi/page.tsx`

**Interfaces:**
- Consumes: `getModelYearStats` (Task 5), `summarizeModelYearAge`/`summarizeAgeByVehicleType` (Task 6), `formatDecimal1`/`formatNumber` (Task 7), `DistributionChart`/`AgeTrendChart` (Task 8).

- [ ] **Step 1: Sayfayı yaz** (markaya-gore-kayit/page.tsx yapısını izle)

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { DistributionChart } from "@/components/DistributionChart";
import { AgeTrendChart } from "@/components/AgeTrendChart";
import { getModelYearStats } from "@/lib/catalog";
import { summarizeModelYearAge, summarizeAgeByVehicleType } from "@/lib/model-year-stats";
import { formatNumber, formatDecimal1 } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

// Veri canlı D1'den (yıllık TÜİK güncellemesi cron'la düşer).
export const dynamic = "force-dynamic";

const PATH = "/istatistikler/ortalama-arac-yasi";
const H1 = "Türkiye'de ortalama araç yaşı ve model yılı dağılımı";
const TITLE = "Türkiye'de Ortalama Araç Yaşı — Model Yılı Dağılımı (TÜİK) | Tramerli";
const DESCRIPTION =
  "Türkiye'de trafiğe kayıtlı otomobil ve tüm taşıtların ortalama yaşı, model yılına göre park " +
  "dağılımı ve yıllara göre yaşlanma trendi — TÜİK Motorlu Kara Taşıtları verisiyle, ücretsiz.";

export const metadata: Metadata = pageMetadata({ title: TITLE, description: DESCRIPTION, path: PATH });

export default async function Page() {
  const rows = await getModelYearStats().catch(() => []);
  const car = summarizeModelYearAge(rows, "otomobil");
  const all = car ? summarizeModelYearAge(rows, "toplam") : null;
  const byType = car ? summarizeAgeByVehicleType(rows, car.latestPeriod) : [];

  const datasetJsonLd = car && {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: H1,
    description: DESCRIPTION,
    url: `${SITE_URL}${PATH}`,
    creator: { "@type": "Organization", name: "Türkiye İstatistik Kurumu (TÜİK)" },
    publisher: { "@type": "Organization", name: SITE_NAME },
    temporalCoverage: `${car.ageTrend[0]?.period ?? car.latestPeriod}/${car.latestPeriod}`,
    isAccessibleForFree: true,
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      {datasetJsonLd && <JsonLd data={datasetJsonLd} />}
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Piyasa", href: "/bul" },
          { name: "Ortalama araç yaşı", href: PATH },
        ]}
      />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{H1}</h1>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          Ortalama araç yaşı, trafiğe kayıtlı taşıtların model yıllarından hesaplanır. Rakamlar
          TÜİK&apos;in Motorlu Kara Taşıtları verisinden gelir ve yıllık güncellenir.
        </p>
      </header>

      {car ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Otomobilin ortalama yaşı · {car.latestPeriod}
              </p>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
                {formatDecimal1(car.averageAge)} yıl
              </p>
              {car.yoyAgeDelta !== null && (
                <p className={"mt-1.5 text-sm " + (car.yoyAgeDelta > 0 ? "text-destructive" : "text-[#1F7A54]")}>
                  bir önceki yıla göre {car.yoyAgeDelta > 0 ? "+" : "−"}{formatDecimal1(Math.abs(car.yoyAgeDelta))} yıl
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">Medyan yaş: {formatDecimal1(car.medianAge)} yıl</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Trafikteki otomobil parkı · {car.latestPeriod}
              </p>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
                {car.totalPark !== null ? formatNumber(car.totalPark) : "—"}
              </p>
              {all && (
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Tüm motorlu taşıtlar: ortalama {formatDecimal1(all.averageAge)} yıl
                </p>
              )}
            </div>
          </div>

          <section aria-labelledby="dagilim" className="space-y-2">
            <h2 id="dagilim" className="text-lg font-semibold text-foreground">Model yılına göre otomobil parkı</h2>
            <DistributionChart
              points={car.distribution.map((d) => ({ label: d.label, value: d.value }))}
              label="Model yılına göre otomobil sayısı"
            />
            <p className="text-xs text-muted-foreground">
              En eski dilim (&quot;1983 ve öncesi&quot;) TÜİK tarafından tek grup olarak
              yayımlanır; ortalama/medyan yaş hesabında model yılı 1983 kabul edilmiştir
              (gerçek yaş biraz daha yüksek olabilir).
            </p>
          </section>

          <section aria-labelledby="trend" className="space-y-2">
            <h2 id="trend" className="text-lg font-semibold text-foreground">Ortalama otomobil yaşı, yıllara göre</h2>
            <AgeTrendChart
              points={car.ageTrend.map((t) => ({ label: String(t.period), value: t.averageAge }))}
              label="Yıllara göre ortalama otomobil yaşı"
            />
          </section>

          {byType.length > 0 && (
            <section aria-labelledby="turler" className="space-y-2">
              <h2 id="turler" className="text-lg font-semibold text-foreground">Araç türüne göre ortalama yaş</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Araç türüne göre ortalama yaş — {car.latestPeriod}</caption>
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th scope="col" className="py-1.5">Tür</th>
                      <th scope="col" className="py-1.5 text-right">Ortalama yaş</th>
                      <th scope="col" className="py-1.5 text-right">Park (adet)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byType.map((r) => (
                      <tr key={r.vehicleType} className="border-b border-border/60">
                        <td className="py-1.5 font-medium text-foreground">{r.label}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatDecimal1(r.averageAge)} yıl</td>
                        <td className="py-1.5 text-right tabular-nums">{formatNumber(r.totalPark)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <p className="text-xs text-muted-foreground">
            Kaynak: TÜİK, Motorlu Kara Taşıtları · {car.latestPeriod}
          </p>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Veri hazırlanıyor — TÜİK serisi kısa süre içinde burada olacak.
        </div>
      )}

      <section className="space-y-1 border-t border-border pt-5 text-sm">
        <p className="text-muted-foreground">Belirli bir aracın bugünkü değerini merak ediyorsanız:</p>
        <p>
          <Link href="/hesapla" className="font-semibold text-gold-deep hover:underline">
            Aracınız kaç para eder? →
          </Link>
        </p>
        <p>
          <Link href="/istatistikler/markaya-gore-kayit" className="font-semibold text-gold-deep hover:underline">
            Markalara göre yeni otomobil kayıtları →
          </Link>
        </p>
      </section>
    </main>
  );
}
```

- [ ] **Step 2: Lint + tip kontrolü**

Run: `npm run lint`
Expected: hata yok (pageMetadata/JsonLd/Breadcrumbs imzaları uyar — hata çıkarsa mevcut sayfalarla karşılaştır).

- [ ] **Step 3: Stage** (`git add app/istatistikler/ortalama-arac-yasi/page.tsx`)

---

## Task 10: Kablolama — sitemap + çapraz link

**Repo:** `tramerli`

**Files:**
- Modify: `app/sitemap-pages.xml/route.ts` (yeni route)
- Modify: `app/istatistikler/markaya-gore-kayit/page.tsx` (yeni sayfaya çapraz link — opsiyonel ama önerilir)

- [ ] **Step 1: `sitemap-pages.xml/route.ts`'e route ekle** (illere-gore-devir/markaya-gore-kayit'in hardcode edildiği yere, ~satır 27-28 civarı)

```ts
    { loc: `${SITE_URL}/istatistikler/ortalama-arac-yasi`, changefreq: "monthly", priority: 0.6 },
```
> Gerçek nesne şekli dosyadaki mevcut girdilerle aynı olmalı (task başında oku; `markaya-gore-kayit` satırını kopyala, slug'ı değiştir).

- [ ] **Step 2: markaya-gore-kayit sayfasına çapraz link ekle** (alt "Aracınız kaç para eder?" section'ının yanına)

```tsx
        <p>
          <Link href="/istatistikler/ortalama-arac-yasi" className="font-semibold text-gold-deep hover:underline">
            Türkiye&apos;de ortalama araç yaşı →
          </Link>
        </p>
```

- [ ] **Step 3: Sitemap testi (varsa) + lint**

Run: `npx vitest run app 2>/dev/null; npm run lint`
Expected: PASS / hata yok. (`app/sitemap-pages.xml` için test yoksa lint yeterli.)

- [ ] **Step 4: Stage** (`git add app/sitemap-pages.xml/route.ts app/istatistikler/markaya-gore-kayit/page.tsx`)

---

## Task 11: Doğrulama + ROADMAP güncelleme

**Repo:** her ikisi

- [ ] **Step 1: Tam test paketleri**

```bash
# ingest
(cd ../tramerli-ingest && npx vitest run)
# frontend
npx vitest run
npm run lint
```
Expected: ikisi de tümü PASS, lint temiz.

- [ ] **Step 2: Sayfayı canlı sür (verify)** — yerel D1'e migration + fixture-benzeri veri yükleyip `/istatistikler/ortalama-arac-yasi`'yı render et

```bash
# 0008 migration'ı yerel D1'e uygula (Task 4), sonra:
npm run dev   # başka terminalde; /istatistikler/ortalama-arac-yasi'yı aç
```
> Yerel D1'de model_year_stats boşsa "Veri hazırlanıyor" kartı görünür (doğru davranış). Gerçek veri için ingest'i yerelde `POST /__run/tuik-model-yili` ile tetikle veya birkaç satır elle INSERT et; ortalama yaş + histogram + trend + tür tablosu görünmeli.

- [ ] **Step 3: ROADMAP'ten tamamlanan maddeyi çıkar** (`tramerli/ROADMAP.md`)

🟢 Yüksek öncelik bloğundaki `MODEL_YIL_V2` bulletını sil. Blok başka madde içermiyorsa "### 🟢 Yüksek öncelik" başlığını da kaldır (boş kalmasın). "Notlar" ve stratejik çıpaya dokunma.

- [ ] **Step 4: Stage** (`git add ROADMAP.md`)

- [ ] **Step 5: Commit (KULLANICI ONAYIYLA)** — onay gelince her iki repoda:

```bash
# tramerli-ingest (branch model-yili-ingest)
git commit -m "feat: TÜİK MODEL_YIL_V2 yıllık park ingest akışı (model_year_stats)"
# tramerli (branch model-yili-yas-dagilimi)
git commit -m "feat: ortalama araç yaşı / model yılı dağılımı istatistik sayfası"
```

---

## Self-Review (yazar kontrolü)

- **Spec coverage:** Veri gerçeği→Task 1 fixture/parser; ingest zinciri→Task 1-3; şema→Task 2/4;
  veri katmanı→Task 5; ortalama-yaş modellemesi (1983_ bandı, medyan, YoY, bütünlük)→Task 6;
  format→Task 7; grafikler→Task 8; sayfa (otomobil-birincil, tüm-taşıtlar ikincil, dipnot,
  boş-veri)→Task 9; sitemap/çapraz link→Task 10; doğrulama+ROADMAP→Task 11. (B) ertelendi
  (spec kapsam dışı) — plan da içermiyor. ✓
- **Placeholder scan:** Tüm kod adımları tam. Task 3/10'daki "mevcut deseni izle" notları test-harness/nesne-şekli içindir (executor o dosyayı okur); mantık kodu tamdır. ✓
- **Type consistency:** `ModelYearRow` (ingest) ile `ModelYearStatRow` (frontend) aynı alan
  adları (`vehicleType/modelYear/period/value`); `modelYear` her yerde `string` (id); `period`
  her yerde `number` (yıl). `getModelYearStats`→`summarizeModelYearAge`→charts tip zinciri tutarlı. ✓
