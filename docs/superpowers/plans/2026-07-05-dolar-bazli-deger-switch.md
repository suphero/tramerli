# Dolar Bazlı Değer: Deflatör Switch + Leaf ₺/$ Grafiği — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Reel değer koruyan/kaybeden" ailesine `Enflasyon | USD` merceği eklemek — 2 yeni indekslenebilir USD sayfası, listelerde USD-bazlı değişim, ve leaf grafiğinde ₺/$ birim toggle'ı.

**Architecture:** Deflatör takılabilir hale gelir: reel değişim `ratio * (baseStart/baseEnd) − 1` formülünde `base`, `cpi_index` (enflasyon) veya yeni `fx_index` (USD) olur. Veri EVDS'ten (TCMB USD/TRY aylık ortalama) `tramerli-ingest` ile çekilir; uygulama D1'i doğrudan okur. Sıralama nominal orana göre kaldığından USD bir **mercektir**, yeni bir sıralama değil.

**Tech Stack:** Next.js 16 (App Router, `force-dynamic`), Cloudflare D1 + OpenNext Workers, Cloudflare cron Worker (`tramerli-ingest`), Vitest + RTL (`makeTestD1` sqlite harness), recharts, Tailwind v4.

## Global Constraints

- **Next.js 16 — eğitim verisinden farklı.** Next kodu yazmadan önce `node_modules/next/dist/docs/` içindeki ilgili rehberi oku.
- **Tüm kullanıcı-yüzü Türkçe;** biçimlendirme `tr-TR` (`lib/format.ts`).
- **Veri rotaları `force-dynamic`;** read-only static cache, ISR YOK. Veri her istekte D1'den canlı okunur.
- **İlke #3 (deflatör = mercek):** `ORDER BY` nominal orana göre kalır; USD yalnız gösterilen yüzdeyi + kopyayı değiştirir. USD "koruyan/kaybeden" enflasyon ile **aynı araçları aynı sırada** listeler.
- **İlke #6 (fail-soft, crash yok):** USD basis'te hiç fx yoksa liste boş-sonuç mesajı gösterir — enflasyon'a DÜŞMEZ. Leaf grafiğinde eksik fx dönemi noktası atlanır; hiç fx yoksa `$` toggle'ı gizlenir.
- **FX = TCMB USD/TRY, aylık ortalama** (`aggregationTypes=avg`); ingest **append-only** (`ON CONFLICT DO NOTHING`).
- **Güncel değer kolonu ₺ kalır** (USD sayfalarında da). USD yalnız değişim kolonunda + leaf toggle'ında.
- **Worker adı `"tramerli"` sabit** (service binding 10143). `wrangler.jsonc` bindings değişirse `wrangler types` ile `worker-configuration.d.ts` yeniden üret.
- **Dürüstlük kopyası:** "TSB kasko referans değeri; piyasa satış fiyatı değildir" her USD sayfasında/dispclaimer'da korunur.
- **İki repo:** `tramerli-ingest` (FX fetch, Faz 1) + `tramerli` (geri kalan), aynı D1.

---

# FAZ 1 — FX verisi (ingest + D1 + backfill)

### Task 1: `fx.ts` — EVDS USD/TRY çekme + upsert (`tramerli-ingest`)

**Files:**
- Create: `tramerli-ingest/src/fx.ts`
- Test: `tramerli-ingest/src/fx.test.ts`

**Interfaces:**
- Consumes: `parseEVDS(body, seriesField)` from `./cpi` (zaten generik). Test harness: `makeTestD1(schema)` from `../test-support/d1-sqlite.mjs`; şema `../test-support/schema.sql`; EVDS **global `fetch`** ile çekilir (cpi.test.ts/run.test.ts deseni — `deps.fetchText` DEĞİL), raw sorgu `(D1 as never as { _sqlite }).._sqlite`.
- Produces: `EVDS_USD_SERIES: string`, `EVDS_USD_FIELD: string`, `type FxRow = { period: number; usd: number }`, `fetchFx(key, startDate, endDate): Promise<FxRow[]>`, `upsertFx(db: D1Database, rows: FxRow[]): Promise<number>`.

- [ ] **Step 1: Add `fx_index` to the ingest test schema**

`tramerli-ingest/test-support/schema.sql` sonuna (upsertFx testi + run testleri bu tabloya yazar):

```sql
CREATE TABLE fx_index (period INTEGER PRIMARY KEY, usd REAL NOT NULL);
```

- [ ] **Step 2: Write the failing tests** (cpi.test.ts desenini birebir izler)

```ts
// tramerli-ingest/src/fx.test.ts
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "../test-support/d1-sqlite.mjs";
import { parseEVDS } from "./cpi";
import { EVDS_USD_FIELD, upsertFx } from "./fx";

describe("fx parse", () => {
  it("EVDS USD gövdesini period+değere çevirir; null'ları eler, artan sıralar", () => {
    const body = JSON.stringify({ items: [
      { Tarih: "2024-4", [EVDS_USD_FIELD]: "32.15" },
      { Tarih: "2024-6", [EVDS_USD_FIELD]: null },
      { Tarih: "2024-5", [EVDS_USD_FIELD]: "32.80" },
    ] });
    expect(parseEVDS(body, EVDS_USD_FIELD).map((r) => [r.period, r.idx]))
      .toEqual([[202404, 32.15], [202405, 32.8]]);
  });
});

describe("upsertFx", () => {
  const schema = readFileSync(path.resolve(__dirname, "../test-support/schema.sql"), "utf8");
  let D1: ReturnType<typeof makeTestD1>;
  beforeEach(() => { D1 = makeTestD1(schema); });
  it("yeni dönem ekler, mevcut dönemi ASLA ezmez, eklenen sayısını döndürür", async () => {
    expect(await upsertFx(D1 as never, [{ period: 202404, usd: 32.15 }])).toBe(1);
    expect(await upsertFx(D1 as never, [{ period: 202404, usd: 99 }, { period: 202405, usd: 32.8 }])).toBe(1);
    const s = (D1 as never as { _sqlite: import("better-sqlite3").Database })._sqlite;
    expect(s.prepare("SELECT period, usd FROM fx_index ORDER BY period").all())
      .toEqual([{ period: 202404, usd: 32.15 }, { period: 202405, usd: 32.8 }]);
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd tramerli-ingest && npx vitest run src/fx.test.ts`
Expected: FAIL — `Cannot find module './fx'`.

- [ ] **Step 4: Write the implementation** (`tramerli-ingest/src/fx.ts`)

```ts
// USD/TRY aylık ORTALAMA (TCMB, EVDS). cpi.ts'in ikizi; parseEVDS generik yeniden kullanılır.
// Seri kimliği EVDS'e karşı doğrulanır (satış = .S.YTL); aggregationTypes=avg (aylık ortalama).
import { parseEVDS } from "./cpi";

export const EVDS_USD_SERIES = "TP.DK.USD.S.YTL";
export const EVDS_USD_FIELD = "TP_DK_USD_S_YTL";
export type FxRow = { period: number; usd: number };

export async function fetchFx(key: string, startDate: string, endDate: string): Promise<FxRow[]> {
  const url = `https://evds3.tcmb.gov.tr/igmevdsms-dis/series=${EVDS_USD_SERIES}` +
    `&startDate=${startDate}&endDate=${endDate}&type=json&frequency=5&aggregationTypes=avg&formulas=0`;
  const res = await fetch(url, { headers: { key } });
  if (!res.ok) throw new Error(`evds fx status ${res.status}`);
  return parseEVDS(await res.text(), EVDS_USD_FIELD).map((r) => ({ period: r.period, usd: r.idx }));
}

// Append-only: yerleşmiş ayın kuru finaldir; günlük refetch penceresi eskiyi EZMEZ (DO NOTHING).
export async function upsertFx(db: D1Database, rows: FxRow[]): Promise<number> {
  if (rows.length === 0) return 0;
  const stmts = rows.map((r) =>
    db.prepare("INSERT INTO fx_index (period, usd) VALUES (?, ?) ON CONFLICT (period) DO NOTHING")
      .bind(r.period, r.usd)
  );
  const results = await db.batch(stmts);
  return results.reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd tramerli-ingest && npx vitest run src/fx.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd tramerli-ingest && git add src/fx.ts src/fx.test.ts test-support/schema.sql && \
git commit -m "feat(ingest): fx.ts — EVDS USD/TRY aylık ortalama çekme + append-only upsert"
```

---

### Task 2: FX'i günlük `runEvds`'e bağla (`tramerli-ingest`)

**Files:**
- Modify: `tramerli-ingest/src/run.ts` (EvdsStatus tipi + runEvds gövdesi)
- Modify: `tramerli-ingest/src/jobs.ts` (evds log satırı)
- Test: `tramerli-ingest/src/run.test.ts` (mevcut evds testinin yanına fx)

**Interfaces:**
- Consumes: `fetchFx`, `upsertFx` from `./fx`.
- Produces: `EvdsStatus` artık `fxFetched`/`fxInserted` taşır; `runEvds` dönüşü `{ cpiWritten, evds }` aynı imzada kalır, `evds` genişler.

- [ ] **Step 1: Write the failing test** (`run.test.ts` — mevcut EVDS testinin desenine göre; EVDS global `fetch` ile gider, URL'e göre cpi/fx ayrılır. `schema` Task 1'de fx_index kazandı.)

```ts
// run.test.ts içine ekle. `D1` modül düzeyi let (beforeEach'te makeTestD1(schema)).
it("runEvds cpi ve fx_index'e yazar", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    new Response(url.includes("GENENDEKS")
      ? JSON.stringify({ items: [{ Tarih: "2024-5", TP_GENENDEKS_T1: "1350.0" }] })
      : JSON.stringify({ items: [{ Tarih: "2024-5", TP_DK_USD_S_YTL: "32.80" }] }), { status: 200 })
  ));
  const deps = {
    now: new Date(Date.UTC(2026, 5, 15)), base: "", evdsKey: "k", tuikKey: "",
    months: 3, fetchText: async () => "null", fetchBytes: async () => new ArrayBuffer(0),
  };
  const { evds } = await runEvds(D1 as never, deps);
  expect(evds.skipped).toBe(false);
  if (!evds.skipped) expect(evds.fxInserted).toBe(1);
  const s = (D1 as never as { _sqlite: import("better-sqlite3").Database })._sqlite;
  expect(s.prepare("SELECT usd FROM fx_index WHERE period=202405").get()).toEqual({ usd: 32.8 });
});
```

> Not: mevcut EVDS testi zaten global `fetch`'i stub'lar; bu test onun yanına eklenir ve mevcut cpi davranışı DEĞİŞMEMELİ (`afterEach` içindeki `vi.unstubAllGlobals`/restore harness'ta hazır).

- [ ] **Step 2: Run test to verify it fails**

Run: `cd tramerli-ingest && npx vitest run src/run.test.ts -t "cpi ve fx"`
Expected: FAIL — `evds.fxInserted` undefined (runEvds henüz fx yazmıyor).

- [ ] **Step 3: Extend `EvdsStatus` and `runEvds`**

`run.ts` — `EvdsStatus` tipini genişlet:

```ts
export type EvdsStatus =
  | { skipped: true }
  | { skipped: false; start: string; end: string; fetched: number; inserted: number;
      fxFetched: number; fxInserted: number };
```

`run.ts` — `runEvds` gövdesi (import satırına `fetchFx, upsertFx` ekle):

```ts
import { fetchCpi, upsertCpi, evdsDateRange } from "./cpi";
import { fetchFx, upsertFx } from "./fx";
// ...
export async function runEvds(
  db: D1Database,
  deps: Deps,
): Promise<{ cpiWritten: number; evds: EvdsStatus }> {
  if (!deps.evdsKey) return { cpiWritten: 0, evds: { skipped: true } };
  const { start, end } = evdsDateRange(deps.now, deps.months + 2);
  const rows = await fetchCpi(deps.evdsKey, start, end);
  const inserted = await upsertCpi(db, rows);
  const fxRows = await fetchFx(deps.evdsKey, start, end);
  const fxInserted = await upsertFx(db, fxRows);
  return {
    cpiWritten: rows.length,
    evds: { skipped: false, start, end, fetched: rows.length, inserted,
            fxFetched: fxRows.length, fxInserted },
  };
}
```

- [ ] **Step 4: Update the evds log line** (`jobs.ts`)

```ts
log: (r) => {
  const { evds } = r as Awaited<ReturnType<typeof runEvds>>;
  console.log(evds.skipped
    ? "evds: skipped (no API key)"
    : `evds: ${evds.start} → ${evds.end}, cpi ${evds.fetched}f/${evds.inserted}i, ` +
      `fx ${evds.fxFetched}f/${evds.fxInserted}i`);
},
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd tramerli-ingest && npx vitest run src/run.test.ts`
Expected: PASS (mevcut cpi assert'leri dahil).

- [ ] **Step 6: Commit**

```bash
cd tramerli-ingest && git add src/run.ts src/jobs.ts src/run.test.ts && \
git commit -m "feat(ingest): günlük evds işine FX (USD/TRY) çekimini bağla"
```

---

### Task 3: D1 migration `fx_index` (`tramerli`)

**Files:**
- Create: `tramerli/d1/migrations/0009_fx_index.sql`

**Interfaces:**
- Produces: `fx_index(period INTEGER PK, usd REAL NOT NULL)` — Faz 2+ ve ingest bunu okur/yazar.

- [ ] **Step 1: Write the migration**

```sql
-- d1/migrations/0009_fx_index.sql
-- USD/TRY aylık ortalama (TCMB EVDS). cpi_index ikizi; reel-değer USD merceği + leaf ₺/$ grafiği.
CREATE TABLE fx_index (
    period INTEGER PRIMARY KEY,   -- YYYYMM
    usd    REAL NOT NULL          -- aylık ortalama USD/TRY
);
```

- [ ] **Step 2: Apply locally and verify the table exists**

Run:
```bash
cd tramerli && npm run migrate:local && \
npx wrangler d1 execute tramerli --local --command "SELECT name FROM sqlite_master WHERE name='fx_index'"
```
Expected: bir satır — `fx_index`.

- [ ] **Step 3: Commit**

```bash
cd tramerli && git add d1/migrations/0009_fx_index.sql && \
git commit -m "feat(d1): 0009 fx_index tablosu (USD/TRY aylık)"
```

> Prod'a uygulama Faz sonunda: `npm run migrate` (deploy CI zaten migration'ları uyguluyor — bkz. CLAUDE.md deploy workflow).

---

### Task 4: FX tarihsel backfill (ops endpoint, `tramerli-ingest`)

Retired Postgres yok → tarihsel FX tek seferlik EVDS backfill ile dolar. Günlük iş yalnız son ~5 ayı taze tutar; 2020-04'ten bugüne geçmiş ayrı doldurulmalı.

**Files:**
- Modify: `tramerli-ingest/src/run.ts` (`runFxBackfill` ekle)
- Modify: `tramerli-ingest/src/index.ts` (ops route `fx-backfill`)
- Test: `tramerli-ingest/src/run.test.ts`

**Interfaces:**
- Consumes: `fetchFx`, `upsertFx`.
- Produces: `runFxBackfill(db, deps, fromPeriod: number): Promise<{ start: string; end: string; fetched: number; inserted: number }>`. EVDS `dd-mm-yyyy` başlangıcı `fromPeriod` (YYYYMM) → ayın 1'i; bitiş `deps.now`.

- [ ] **Step 1: Write the failing test**

```ts
// run.test.ts — import satırına runFxBackfill ekle: import { ..., runFxBackfill } from "./run";
it("runFxBackfill 2020-04'ten bugüne tek çekişte doldurur", async () => {
  vi.stubGlobal("fetch", vi.fn(async () =>
    new Response(JSON.stringify({ items: [
      { Tarih: "2020-4", TP_DK_USD_S_YTL: "6.90" },
      { Tarih: "2024-5", TP_DK_USD_S_YTL: "32.80" },
    ] }), { status: 200 })
  ));
  const deps = {
    now: new Date(Date.UTC(2024, 5, 15)), base: "", evdsKey: "k", tuikKey: "",
    months: 3, fetchText: async () => "null", fetchBytes: async () => new ArrayBuffer(0),
  };
  const r = await runFxBackfill(D1 as never, deps, 202004);
  expect(r.start).toBe("01-04-2020");
  expect(r.inserted).toBe(2);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd tramerli-ingest && npx vitest run src/run.test.ts -t backfill`
Expected: FAIL — `runFxBackfill is not a function`.

- [ ] **Step 3: Implement `runFxBackfill`** (`run.ts`)

```ts
export async function runFxBackfill(
  db: D1Database, deps: Deps, fromPeriod: number,
): Promise<{ start: string; end: string; fetched: number; inserted: number }> {
  const y = Math.floor(fromPeriod / 100), m = fromPeriod % 100;
  const pad = (n: number) => String(n).padStart(2, "0");
  const start = `01-${pad(m)}-${y}`;
  const end = `${pad(deps.now.getUTCDate())}-${pad(deps.now.getUTCMonth() + 1)}-${deps.now.getUTCFullYear()}`;
  const rows = await fetchFx(deps.evdsKey, start, end);
  const inserted = await upsertFx(db, rows);
  return { start, end, fetched: rows.length, inserted };
}
```

- [ ] **Step 4: Add ops route** (`index.ts`, `/__run` fetch handler, `seg` dallanmasına ekle)

```ts
// index.ts — job dispatch'inden ÖNCE, seg === "all" bloğunun altına:
if (seg === "fx-backfill") {
  return Response.json(await runFxBackfill(env.DB, deps, 202004));
}
```
(Dosya başında `import { runIngest, runFxBackfill, type Deps } from "./run";`)

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd tramerli-ingest && npx vitest run src/run.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd tramerli-ingest && git add src/run.ts src/index.ts src/run.test.ts && \
git commit -m "feat(ingest): fx-backfill ops endpoint (2020-04→bugün tek çekiş)"
```

- [ ] **Step 7: Doldur (ops — local + prod)**

Local D1 (görsel test için gerekli):
```bash
# ingest'i local D1'e bağlı çalıştırıp backfill'i tetikle (mevcut ops deseni):
cd tramerli-ingest && npx wrangler dev &
curl -s -X POST localhost:8787/__run/fx-backfill -H "authorization: Bearer $RUN_TOKEN"
# beklenen JSON: { start:"01-04-2020", end:"...", fetched: ~75, inserted: ~75 }
```
Prod (Faz 1 deploy sonrası, bir kez):
```bash
curl -s -X POST https://<ingest-worker>/__run/fx-backfill -H "authorization: Bearer $RUN_TOKEN"
```
> `EVDS_API_KEY` worker env'inde mevcut. `fetched≈0` gelirse seri kimliğini (`TP.DK.USD.S.YTL`) EVDS'e karşı doğrula (spec Seri kararı).

---

# FAZ 2 — Takılabilir deflatör (sorgu katmanı)

### Task 5: `db.ts` — `fx_index` okuma + `basis` ile retention (`tramerli`)

**Files:**
- Modify: `tramerli/lib/db.ts` (`SearchFilters`, `fxIndex`, `latestCommonPeriod` basis'i, retention dalı)
- Test: `tramerli/lib/db.test.ts` (schema listesine 0009 ekle; fx seed + usd assert)

**Interfaces:**
- Consumes: mevcut `cpiIndex`, `searchVehicles`.
- Produces: `SearchFilters.basis?: "enflasyon" | "usd"`; `fxIndex(db, period): Promise<number | null>`; `latestCommonPeriod(db, basis?)` — basis'e göre `cpi_index`/`fx_index` EXISTS.

- [ ] **Step 1: Extend the test seed + add a usd assertion** (`db.test.ts`)

Schema dizisine `"0009_fx_index.sql"` ekle. `seed()` içine fx satırları ekle (cpi ile aynı dönemler, farklı çarpan ki USD yüzdesi cpi'den ayrışsın):

```ts
// seed() sonuna:
s.exec(`INSERT INTO fx_index (period, usd) VALUES (202305, 20.0), (202401, 20.0), (202405, 30.0);`);
```

Yeni test:

```ts
it("retention usd basis: reel değişimi USD çarpanıyla hesaplar, sıra korunur", async () => {
  // Focus: price 100000→135000 (ratio 1.35). usd 20→30 → USD change = 1.35*(20/30)-1 = -0.10
  const rows = await db.searchVehicles(D1, { sort: "retention_desc", basis: "usd", limit: 25, offset: 0 });
  const focus = rows.find((r) => r.model.name === "Focus")!;
  expect(focus.realChange).toBeCloseTo(-0.10, 6);   // USD bazında değişim
  expect(focus.nominalChange).toBeCloseTo(0.35, 6);  // nominal ₺ değişmez
  // enflasyon (cpi 1000→1350): 1.35*(1000/1350)-1 = 0 → USD ile enflasyon FARKLI yüzde, AYNI sıra
  const infl = await db.searchVehicles(D1, { sort: "retention_desc", basis: "enflasyon", limit: 25, offset: 0 });
  expect(infl.map((r) => r.model.name)).toEqual(rows.map((r) => r.model.name));
});

it("fx yoksa usd basis boş döner (fail-soft)", async () => {
  await D1.prepare("DELETE FROM fx_index").run();
  const rows = await db.searchVehicles(D1, { sort: "retention_desc", basis: "usd", limit: 25, offset: 0 });
  expect(rows).toEqual([]);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd tramerli && npx vitest run lib/db.test.ts`
Expected: FAIL — `basis` bilinmiyor / `no such table: fx_index` (schema'ya 0009 eklenince tablo gelir, ama `fxIndex`/basis mantığı yok → yanlış değer).

- [ ] **Step 3: Implement `SearchFilters.basis`, `fxIndex`, `latestCommonPeriod(basis)`** (`db.ts`)

> Not: `Basis` **isimli tipi** `lib/presets.ts`'te tanımlanır (Task 7 — client-güvenli katman). `db.ts` (potansiyel server-only) inline `"enflasyon" | "usd"` birliği kullanır ki client bileşenleri db.ts'e bağlanmasın.

```ts
export type SearchFilters = {
  sort: string; yearMin?: number | null; yearMax?: number | null;
  priceMin?: number | null; priceMax?: number | null; limit: number; offset: number;
  basis?: "enflasyon" | "usd";
};

export async function fxIndex(db: D1Database, period: number): Promise<number | null> {
  const row = await db.prepare("SELECT usd FROM fx_index WHERE period = ?").bind(period).first<{ usd: number }>();
  return row ? row.usd : null;
}
```

`latestCommonPeriod`'a basis parametresi (varsayılan enflasyon → mevcut davranış birebir):

```ts
export async function latestCommonPeriod(db: D1Database, basis: "enflasyon" | "usd" = "enflasyon"): Promise<number | null> {
  const table = basis === "usd" ? "fx_index" : "cpi_index";
  const p = await scalarInt(
    db,
    `SELECT COALESCE(MAX(ip.period),0) AS v FROM insurance_prices ip
     WHERE EXISTS (SELECT 1 FROM ${table} c WHERE c.period = ip.period)`
  );
  return p > 0 ? p : null;
}
```

- [ ] **Step 4: Branch the retention factor by basis** (`db.ts` `searchVehicles`, retention dalı)

`if (f.sort === "retention_asc" || f.sort === "retention_desc")` bloğunun başını değiştir:

```ts
const basis = f.basis ?? "enflasyon";
const pEnd = await latestCommonPeriod(db, basis);
if (pEnd === null) return [];
const pStart = pEnd - 100;
const baseEnd = basis === "usd" ? await fxIndex(db, pEnd) : await cpiIndex(db, pEnd);
const baseStart = basis === "usd" ? await fxIndex(db, pStart) : await cpiIndex(db, pStart);
if (!baseEnd || !baseStart) return [];
```

Ve `results.map` içinde `cpiStart/cpiEnd` yerine `baseStart/baseEnd`:

```ts
return {
  year: r.year, brand: { code: r.bcode, name: r.bname }, model: { code: r.mcode, name: r.mname },
  price: r.price, nominalChange: ratio - 1, realChange: ratio * (baseStart / baseEnd) - 1,
  startPrice: r.startPrice, endPeriod: pEnd, startPeriod: pStart,
};
```

(SQL `ORDER BY (e.price/st.price)` DEĞİŞMEZ — İlke #3.)

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run lib/db.test.ts`
Expected: PASS (mevcut enflasyon assert'leri dahil — regresyon yok).

- [ ] **Step 6: Commit**

```bash
cd tramerli && git add lib/db.ts lib/db.test.ts && \
git commit -m "feat(db): retention'a takılabilir deflatör (basis: enflasyon|usd) + fx_index okuma"
```

---

### Task 6: `basis`'i route + server client'a geçir (`tramerli`)

**Files:**
- Modify: `tramerli/app/api/search/route.ts` (basis oku/doğrula/geçir)
- Modify: `tramerli/lib/catalog.ts` (`searchVehicles` basis + cache anahtarı)
- Test: `tramerli/app/api/search/route.test.ts`

**Interfaces:**
- Consumes: `SearchFilters.basis` (Task 5).
- Produces: `/api/search?...&basis=usd`; `catalog.searchVehicles({..., basis})` cache anahtarı basis'i içerir.

- [ ] **Step 1: Write the failing test** (`route.test.ts` — mevcut desene göre)

```ts
it("basis=usd filtresini kabul eder, geçersiz basis 400", async () => {
  const ok = await GET(new Request("http://x/api/search?sort=retention_desc&basis=usd"));
  expect(ok.status).toBe(200);
  const bad = await GET(new Request("http://x/api/search?sort=retention_desc&basis=eur"));
  expect(bad.status).toBe(400);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run app/api/search/route.test.ts`
Expected: FAIL — `basis=eur` 200 dönüyor (doğrulama yok).

- [ ] **Step 3: Validate + pass `basis` in the route** (`app/api/search/route.ts`)

Retention/price (non-age) dalından hemen önce:

```ts
const basisRaw = u.searchParams.get("basis");
if (basisRaw !== null && basisRaw !== "enflasyon" && basisRaw !== "usd") {
  return NextResponse.json({ error: "invalid basis" }, { status: 400 });
}
const basis = basisRaw === "usd" ? "usd" : "enflasyon";
// ...
const f: SearchFilters = { sort, yearMin, yearMax, priceMin, priceMax, limit, offset, basis };
```

- [ ] **Step 4: Add `basis` to the cached server client** (`lib/catalog.ts` `searchVehicles`)

```ts
const f: SearchFilters = {
  sort: (params.sort as string) || "price_desc",
  yearMin: num("year_min"), yearMax: num("year_max"),
  priceMin: num("price_min"), priceMax: num("price_max"),
  limit: num("limit") ?? 50, offset: num("offset") ?? 0,
  basis: params.basis === "usd" ? "usd" : "enflasyon",
};
// ...
const key = `search-${f.sort ?? "price_desc"}-${f.basis}-${f.limit ?? ""}-${f.offset ?? ""}`;
```

> Kritik: cache anahtarına `basis` şart — yoksa USD ile enflasyon sonuçları çakışır.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run app/api/search/route.test.ts lib/catalog.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd tramerli && git add app/api/search/route.ts lib/catalog.ts app/api/search/route.test.ts && \
git commit -m "feat(search): basis parametresi (route doğrulama + cache anahtarı)"
```

---

# FAZ 3 — Preset'ler, sayfalar, switch

### Task 7: USD preset'leri + basis switch haritası (`tramerli`)

**Files:**
- Modify: `tramerli/lib/presets.ts`
- Test: `tramerli/lib/presets.test.ts`

**Interfaces:**
- Produces: `FinderPreset.basis?: Basis`; 2 yeni preset (`dolar-bazinda-deger-koruyan-araclar`, `dolar-bazinda-deger-kaybeden-araclar`); `getBasisSwitch(slug): { basis: Basis; label: string; slug: string; active: boolean }[] | null`.

- [ ] **Step 1: Write the failing test**

```ts
// presets.test.ts
import { getPreset, getBasisSwitch } from "./presets";

it("USD koruyan preset'i usd basis + doğru sort taşır", () => {
  const p = getPreset("dolar-bazinda-deger-koruyan-araclar");
  expect(p?.basis).toBe("usd");
  expect(p?.sort).toBe("retention_desc");
  expect(p?.axis).toBe("reel");
});

it("getBasisSwitch koruyan grubunda 2 seçenek, aktif işaretli", () => {
  const sw = getBasisSwitch("reel-degerini-koruyan-araclar");
  expect(sw?.map((o) => o.basis)).toEqual(["enflasyon", "usd"]);
  expect(sw?.find((o) => o.basis === "enflasyon")?.active).toBe(true);
  expect(sw?.find((o) => o.basis === "usd")?.slug).toBe("dolar-bazinda-deger-koruyan-araclar");
});

it("getBasisSwitch reel-olmayan slug'da null", () => {
  expect(getBasisSwitch("en-yuksek-degerli-araclar")).toBeNull();
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run lib/presets.test.ts`
Expected: FAIL — `getBasisSwitch` yok, USD preset yok.

- [ ] **Step 3: Add `basis` field + USD presets** (`presets.ts`)

`FinderPreset` tipine ekle: `basis?: Basis;` ve `export type Basis = "enflasyon" | "usd";`

Mevcut iki reel preset'e `basis: "enflasyon",` ekle. `FINDER_PRESETS`'e iki yeni giriş (reel enflasyon presetlerinden hemen sonra):

```ts
  {
    slug: "dolar-bazinda-deger-koruyan-araclar",
    axis: "reel",
    sort: "retention_desc",
    basis: "usd",
    title: "Dolar Bazında Değerini En İyi Koruyan Araçlar | Tramerli",
    h1: "Dolar bazında değerini en iyi koruyan araçlar",
    description:
      "TSB kasko değerinin her ayın TCMB USD/TRY kuruyla dolara çevrilmiş hâline göre son 12 ayda en az değer kaybeden araçlar. Kasko referansıdır, piyasa satış fiyatı değildir.",
    menuTitle: "Dolar bazında değer koruyan araçlar",
    menuDesc: "USD (TCMB kuru) bazında en az değer kaybeden modeller.",
    intro:
      "Nominal lira fiyatı artmış olsa bile bir araç dolar bazında değer kaybedebilir. Aşağıdaki modeller, TSB kasko değeri her ayın TCMB USD/TRY kuruyla dolara çevrildiğinde son 12 ayda değerini en iyi koruyanlar.",
  },
  {
    slug: "dolar-bazinda-deger-kaybeden-araclar",
    axis: "reel",
    sort: "retention_asc",
    basis: "usd",
    title: "Dolar Bazında Değer Kaybeden Araçlar | Tramerli",
    h1: "Dolar bazında değer kaybeden araçlar",
    description:
      "TSB kasko değerinin TCMB USD/TRY kuruyla dolara çevrilmiş hâline göre son 12 ayda en çok değer kaybeden araçlar. Kasko referansıdır, piyasa satış fiyatı değildir.",
    menuTitle: "Dolar bazında değer kaybeden araçlar",
    menuDesc: "USD (TCMB kuru) bazında en çok gerileyen modeller.",
    intro:
      "Aşağıdaki modeller son 12 ayda dolar bazında en çok değer kaybedenler — nominal lira fiyatları artmış olsa bile TCMB USD/TRY kuruyla dolara çevrildiğinde alım gücü olarak geriledi.",
  },
```

`getBasisSwitch` + aile haritası (dosya sonuna):

```ts
type ReelFamily = { basis: Basis; label: string; koruyan: string; kaybeden: string };
const REEL_FAMILIES: ReelFamily[] = [
  { basis: "enflasyon", label: "Enflasyon", koruyan: "reel-degerini-koruyan-araclar", kaybeden: "reel-deger-kaybeden-araclar" },
  { basis: "usd",       label: "USD",       koruyan: "dolar-bazinda-deger-koruyan-araclar", kaybeden: "dolar-bazinda-deger-kaybeden-araclar" },
];

export function getBasisSwitch(
  slug: string,
): { basis: Basis; label: string; slug: string; active: boolean }[] | null {
  const dir: "koruyan" | "kaybeden" | null =
    REEL_FAMILIES.some((f) => f.koruyan === slug) ? "koruyan" :
    REEL_FAMILIES.some((f) => f.kaybeden === slug) ? "kaybeden" : null;
  if (!dir) return null;
  return REEL_FAMILIES.map((f) => ({ basis: f.basis, label: f.label, slug: f[dir], active: f[dir] === slug }));
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run lib/presets.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd tramerli && git add lib/presets.ts lib/presets.test.ts && \
git commit -m "feat(presets): USD dolar-bazında koruyan/kaybeden preset'leri + getBasisSwitch"
```

---

### Task 8: `formatUsd` (`tramerli`)

**Files:**
- Modify: `tramerli/lib/format.ts`
- Test: `tramerli/lib/format.test.ts`

**Interfaces:**
- Produces: `formatUsd(value: number): string` — tr-TR gruplama, `$` önekli, ondalıksız (ör. `12500` → `$12.500`).

- [ ] **Step 1: Write the failing test**

```ts
import { formatUsd } from "./format";
it("formats whole USD as $12.500 (tr grouping)", () => {
  expect(formatUsd(12500)).toBe("$12.500");
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run lib/format.test.ts -t "whole USD"`
Expected: FAIL — `formatUsd is not a function`.

- [ ] **Step 3: Implement `formatUsd`** (`format.ts`)

```ts
const usd = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
/** Whole-USD, tr-TR grouping with $ sign, e.g. 12500 -> "$12.500". */
export function formatUsd(value: number): string {
  // Intl "USD" tr-TR "$12.500" verir (bazı ortamlarda "US$"); NBSP/uzun ön ek gelirse normalize et.
  return usd.format(value).replace(/^US\$\s?/, "$").replace(/ /g, "");
}
```

- [ ] **Step 4: Run to verify it passes** (gerekirse assert'i çıktı ortamına göre `$12.500`'a sabitle)

Run: `cd tramerli && npx vitest run lib/format.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd tramerli && git add lib/format.ts lib/format.test.ts && \
git commit -m "feat(format): formatUsd (tr-TR, $ önekli, ondalıksız)"
```

---

### Task 9: `BasisSwitch` bileşeni (`tramerli`)

**Files:**
- Create: `tramerli/components/BasisSwitch.tsx`
- Test: `tramerli/components/BasisSwitch.test.tsx`

**Interfaces:**
- Consumes: `getBasisSwitch` (Task 7).
- Produces: `<BasisSwitch slug={string} />` — segmented `<Link>` grubu; slug reel değilse `null`.

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from "@testing-library/react";
import { BasisSwitch } from "./BasisSwitch";

it("koruyan slug'da Enflasyon+USD linkleri, aktif aria-current", () => {
  render(<BasisSwitch slug="reel-degerini-koruyan-araclar" />);
  const enf = screen.getByRole("link", { name: "Enflasyon" });
  expect(enf).toHaveAttribute("aria-current", "page");
  const usd = screen.getByRole("link", { name: "USD" });
  expect(usd).toHaveAttribute("href", "/bul/dolar-bazinda-deger-koruyan-araclar");
});

it("reel olmayan slug'da hiçbir şey render etmez", () => {
  const { container } = render(<BasisSwitch slug="en-yuksek-degerli-araclar" />);
  expect(container).toBeEmptyDOMElement();
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run components/BasisSwitch.test.tsx`
Expected: FAIL — modül yok.

- [ ] **Step 3: Implement `BasisSwitch`** (`ChartSwitcher`'ın segmented stiliyle uyumlu)

```tsx
import Link from "next/link";
import { getBasisSwitch } from "@/lib/presets";

/** Reel aile sayfalarında Enflasyon|USD merceği: yönü (koruyan/kaybeden) koruyarak
 *  kardeş slug'a <Link> ile geçiş. Her hedef indekslenebilir gerçek bir URL'dir. */
export function BasisSwitch({ slug }: { slug: string }) {
  const options = getBasisSwitch(slug);
  if (!options) return null;
  return (
    <div className="flex justify-center">
      <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1" role="group" aria-label="Değer merceği">
        {options.map((o) => (
          <Link
            key={o.basis}
            href={`/bul/${o.slug}`}
            prefetch={false}
            aria-current={o.active ? "page" : undefined}
            className={
              "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors " +
              (o.active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-secondary/60")
            }
          >
            {o.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run components/BasisSwitch.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd tramerli && git add components/BasisSwitch.tsx components/BasisSwitch.test.tsx && \
git commit -m "feat(ui): BasisSwitch — Enflasyon|USD segmented mercek geçişi"
```

---

### Task 10: `FinderResultList` — basis'e göre etiket (`tramerli`)

**Files:**
- Modify: `tramerli/components/FinderResultList.tsx`
- Modify: `tramerli/components/FinderResults.tsx` (basis prop geçişi + loadMore)
- Test: `tramerli/components/FinderResultList.test.tsx` (yoksa oluştur)

**Interfaces:**
- Consumes: `FinderRow` (`real_change` = seçili basis'e göre değişim).
- Produces: `FinderResultList` + `FinderResults` `basis: Basis` prop'u alır; usd → satırda `USD ±%`, enflasyon → `reel ±%` (ikincil `nom ±%` her ikisinde).

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from "@testing-library/react";
import { FinderResultList } from "./FinderResultList";

const row = {
  year: 2020, brand: { code: 3, name: "Ford", slug: "ford" }, model: { code: 143, name: "Focus", slug: "focus" },
  current_price: 135000, nominal_change: 0.35, real_change: -0.10, start_price: 100000, end_period: 202405, start_period: 202305,
};

it("usd basis satırda 'USD' etiketi gösterir", () => {
  render(<FinderResultList rows={[row]} axis="reel" basis="usd" />);
  expect(screen.getByText(/USD/)).toBeInTheDocument();
});
it("enflasyon basis 'reel' etiketi gösterir", () => {
  render(<FinderResultList rows={[row]} axis="reel" basis="enflasyon" />);
  expect(screen.getByText(/reel/)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run components/FinderResultList.test.tsx`
Expected: FAIL — `basis` prop tipte yok / "USD" bulunamıyor.

- [ ] **Step 3: Add `basis` prop + label** (`FinderResultList.tsx`)

İmza ve etiket:

```tsx
import type { Basis } from "@/lib/presets";
// ...
export function FinderResultList({
  rows, axis, basis = "enflasyon",
}: {
  rows: FinderRow[];
  axis: "reel" | "fiyat";
  basis?: Basis;
}) {
  const changeLabel = basis === "usd" ? "USD" : "reel";
```

Değişim `<span>` içinde `reel {formatSignedPercent(...)}` → `{changeLabel} {formatSignedPercent(...)}`. (Güncel değer kolonu ₺ kalır — İlke.)

- [ ] **Step 4: Thread `basis` through `FinderResults`** (`FinderResults.tsx`)

Prop ekle ve hem `loadMore` fetch'ine hem listeye geçir:

```tsx
export function FinderResults({
  initialRows, axis, sort, basis = "enflasyon",
}: {
  initialRows: FinderRow[]; axis: "reel" | "fiyat"; sort: FinderSort; basis?: Basis;
}) {
  // ...
  const next = await searchVehicles({ sort, basis, limit: PAGE, offset: rows.length });
  // ...
  return (
    <div className="space-y-3">
      <FinderResultList rows={rows} axis={axis} basis={basis} />
      {/* ... */}
```
(`import type { Basis } from "@/lib/presets";` ekle. `searchVehicles` params zaten `basis`'i taşır — Task 6.)

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run components/FinderResultList.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd tramerli && git add components/FinderResultList.tsx components/FinderResults.tsx components/FinderResultList.test.tsx && \
git commit -m "feat(ui): finder listesinde basis'e göre değişim etiketi (USD|reel)"
```

---

### Task 11: `/bul/[slug]` — switch + basis'li sorgu + disclaimer (`tramerli`)

**Files:**
- Modify: `tramerli/app/bul/[slug]/page.tsx` (reel dalı)
- Test: `tramerli/app/bul/[slug]/page.test.tsx`

**Interfaces:**
- Consumes: `getBasisSwitch`, `BasisSwitch`, `preset.basis`, `searchVehicles({basis})`.
- Produces: USD slug'ları render olur, header'da `BasisSwitch`, USD disclaimer'ı + kaynak damgası.

- [ ] **Step 1: Write the failing test**

```tsx
it("USD koruyan sayfası switch + USD disclaimer render eder", async () => {
  const ui = await Page({ params: Promise.resolve({ slug: "dolar-bazinda-deger-koruyan-araclar" }),
                          searchParams: Promise.resolve({}) });
  render(ui);
  expect(screen.getByRole("group", { name: "Değer merceği" })).toBeInTheDocument();
  expect(screen.getByText(/TCMB USD\/TRY/)).toBeInTheDocument();
});
```
(Mevcut `page.test.tsx` D1 mock desenini kullan — searchVehicles'ı boş/örnek satırla stub'la.)

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run app/bul/[slug]/page.test.tsx`
Expected: FAIL — switch yok / disclaimer metni yok.

- [ ] **Step 3: Wire basis into the reel branch** (`page.tsx`)

`import { getPreset } from "@/lib/presets";` yanına `BasisSwitch`'i ekle: `import { BasisSwitch } from "@/components/BasisSwitch";`

Reel dalında (yas dalından sonraki blok), `const basis = preset.basis ?? "enflasyon";` tanımla ve sorguya geçir:

```tsx
const basis = preset.basis ?? "enflasyon";
const rows = await searchVehicles({ sort: preset.sort, basis, limit: 25, offset: 0 });
```

Header'a switch (h1'in hemen altına) ve basis'e göre disclaimer/damga:

```tsx
<h1 className="text-3xl font-bold tracking-tight text-foreground">{preset.h1}</h1>
{preset.axis === "reel" && <BasisSwitch slug={slug} />}
{window && (
  <p className="text-xs text-muted-foreground">
    <span className="font-semibold text-secondary-foreground">{window}</span> · 12 aylık{" "}
    {basis === "usd" ? "USD-bazlı" : "reel"} değişim · kaynak: TSB kasko +{" "}
    {basis === "usd" ? "TCMB USD/TRY" : "TÜİK genel TÜFE"}
  </p>
)}
{preset.axis === "reel" && (
  <p className="text-xs italic text-muted-foreground">
    {basis === "usd"
      ? "USD değeri = TSB kasko referans değerinin her ayın TCMB USD/TRY kuruyla dolara çevrilmiş hâli; piyasa satış fiyatı değildir."
      : "Reel değer = TSB kasko referans değerinin TÜİK genel TÜFE ile düzeltilmiş hâli; piyasa satış fiyatı değildir. Tutarlar en güncel TÜFE ayının parasıyla."}
  </p>
)}
```

`FinderResults`'a basis geçir:

```tsx
<FinderResults initialRows={rows} axis={preset.axis} sort={preset.sort} basis={basis} />
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run app/bul/[slug]/page.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd tramerli && git add "app/bul/[slug]/page.tsx" "app/bul/[slug]/page.test.tsx" && \
git commit -m "feat(bul): USD sayfalarında BasisSwitch + USD disclaimer/damga + basis'li sorgu"
```

---

### Task 12: OG kartı — basis'e göre etiket/damga (`tramerli`)

**Files:**
- Modify: `tramerli/lib/og/preset-card.tsx`
- Modify: `tramerli/app/api/og/route.tsx` (preset dalı)
- Test: `tramerli/lib/og/preset-card.test.tsx`

**Interfaces:**
- Produces: `PresetCardProps.basis?: Basis`; usd → satırda `$ ±%`, damga `TCMB USD/TRY`.

- [ ] **Step 1: Write the failing test**

```tsx
it("usd basis kartında $ etiketi + TCMB damgası", () => {
  const html = renderToStaticMarkup(
    buildPresetCard({ title: "Dolar bazında değer koruyan araçlar", axis: "reel", basis: "usd",
      rows: [{ rank: 1, label: "2020 Ford Focus", price: 135000, realChange: -0.10 }],
      stampLabel: "Kaynak: TSB kasko + TCMB USD/TRY · Mayıs 2025 → Mayıs 2026" })
  );
  expect(html).toContain("USD");                 // "$/USD" etiketi
  expect(html).toContain("TCMB USD/TRY");
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run lib/og/preset-card.test.tsx`
Expected: FAIL — `basis` prop yok.

- [ ] **Step 3: Add `basis` to the card** (`preset-card.tsx`)

`PresetCardProps`'a `basis?: "enflasyon" | "usd";`. Reel dalındaki `reel {formatSignedPercent(r.realChange)}`'i:

```tsx
{p.axis === "reel" ? (
  <span style={{ display: "flex", fontWeight: 700, color: r.realChange < 0 ? "#F87171" : "#34D399" }}>
    {p.basis === "usd" ? "USD" : "reel"} {formatSignedPercent(r.realChange)}
  </span>
) : /* ... */}
```

- [ ] **Step 4: Pass `basis` + usd stamp in the route** (`app/api/og/route.tsx` non-yas dalı)

```tsx
const basis = preset.basis ?? "enflasyon";
rows = await searchVehicles({ sort: preset.sort, basis, limit: 10, offset: 0 });
// ...
stampLabel =
  preset.axis === "reel"
    ? `Kaynak: TSB kasko + ${basis === "usd" ? "TCMB USD/TRY" : "TÜİK TÜFE"} · ${formatPeriod(rows[0].start_period)} → ${formatPeriod(rows[0].end_period)}`
    : `Kaynak: TSB Kasko Değer Listesi · ${formatPeriod(rows[0].end_period)}`;
// ...
buildPresetCard({ title: preset.h1, axis: preset.axis, basis, rows: cardRows, stampLabel }),
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run lib/og/preset-card.test.tsx app/api/og/route.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd tramerli && git add lib/og/preset-card.tsx app/api/og/route.tsx lib/og/preset-card.test.tsx && \
git commit -m "feat(og): preset kartında basis'e göre USD etiketi + TCMB damgası"
```

---

# FAZ 4 — Leaf ₺/$ grafiği

### Task 13: FX map okuma — `fxAll` + `getFxMap` + `/api/fx` (`tramerli`)

**Files:**
- Modify: `tramerli/lib/db.ts` (`fxAll`)
- Modify: `tramerli/lib/catalog.ts` (`getFxMap`)
- Create: `tramerli/app/api/fx/route.ts`
- Modify: `tramerli/lib/api.ts` (`getFx`)
- Test: `tramerli/lib/db.test.ts` (fxAll)

**Interfaces:**
- Produces: `db.fxAll(db): Promise<{ period: number; usd: number }[]>`; `catalog.getFxMap(): Promise<Record<string, number>>` (anahtar = YYYYMM string); `api.getFx(): Promise<Record<string, number>>`; `GET /api/fx`.

- [ ] **Step 1: Write the failing test** (`db.test.ts`)

```ts
it("fxAll tüm fx_index satırlarını period ASC döndürür", async () => {
  const all = await db.fxAll(D1);
  expect(all).toEqual([
    { period: 202305, usd: 20.0 }, { period: 202401, usd: 20.0 }, { period: 202405, usd: 30.0 },
  ]);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run lib/db.test.ts -t fxAll`
Expected: FAIL — `fxAll is not a function`.

- [ ] **Step 3: Implement `fxAll` / `getFxMap` / route / client**

`lib/db.ts`:
```ts
export async function fxAll(db: D1Database): Promise<{ period: number; usd: number }[]> {
  const { results } = await db.prepare("SELECT period, usd FROM fx_index ORDER BY period ASC")
    .all<{ period: number; usd: number }>();
  return results;
}
```

`lib/catalog.ts` (cached; anahtar = YYYYMM string, MonthPrice.period date'inden türetilecek):
```ts
export async function getFxMap(): Promise<Record<string, number>> {
  return cached("fx-map", CATALOG_TTL_SECONDS, async () => {
    const rows = await svcDb.fxAll(getDb());
    return Object.fromEntries(rows.map((r) => [String(r.period), r.usd]));
  });
}
```

`app/api/fx/route.ts`:
```ts
import { NextResponse } from "next/server";
import { getFxMap } from "@/lib/catalog";
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(await getFxMap());
}
```

`lib/api.ts`:
```ts
export function getFx(): Promise<Record<string, number>> {
  return getJSON<Record<string, number>>("/fx");
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run lib/db.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd tramerli && git add lib/db.ts lib/catalog.ts app/api/fx/route.ts lib/api.ts lib/db.test.ts && \
git commit -m "feat(fx): fxAll + getFxMap + /api/fx (leaf grafiği için USD/dönem haritası)"
```

---

### Task 14: `ValueChart` — ₺/$ birim toggle + dönüşüm (`tramerli`)

**Files:**
- Modify: `tramerli/components/ValueChart.tsx`
- Test: `tramerli/components/ValueChart.test.tsx` (yoksa oluştur)

**Interfaces:**
- Consumes: `fxByPeriod?: Record<string, number>` (anahtar YYYYMM string).
- Produces: `<ValueChart history series fxByPeriod? />` — `₺|$` toggle; USD'de değerler `price / fx[YYYYMM]`, eksen/tooltip/tablo `formatUsd`. `fxByPeriod` boş/yoksa toggle gizli.

- [ ] **Step 1: Write the failing test** (saf dönüşüm yardımcısı üzerinden — grafik render'ından bağımsız test edilebilir)

```tsx
import { toUsdRows, periodKey } from "./ValueChart";

it("periodKey valid_from date'ini YYYYMM'e çevirir", () => {
  expect(periodKey("2024-05-01")).toBe("202405");
});
it("toUsdRows fiyatı dönemin fx'iyle böler; fx yoksa null bırakır", () => {
  const rows = [{ period: "2024-05-01", tramersiz: 300000, tramerli: undefined }];
  const fx = { "202405": 30 };
  expect(toUsdRows(rows, fx)).toEqual([{ period: "2024-05-01", tramersiz: 10000, tramerli: undefined }]);
  expect(toUsdRows([{ period: "2024-06-01", tramersiz: 300000 }], fx)[0].tramersiz).toBeNull();
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run components/ValueChart.test.tsx`
Expected: FAIL — `toUsdRows`/`periodKey` export edilmemiş.

- [ ] **Step 3: Add pure helpers + `unit` toggle** (`ValueChart.tsx`)

Saf yardımcılar (export — test için) ve dönüşüm:

```tsx
// USD dönüşümünde fx'i eksik dönem tramersiz'i null olur (grafikte boşluk); tramerli
// yoksa undefined kalır. Bu yüzden ayrı bir gösterim tipi (Row'un tramersiz'i number).
type DisplayRow = { period: string; tramersiz: number | null; tramerli?: number };

export function periodKey(iso: string): string {
  return iso.slice(0, 7).replace("-", ""); // "2024-05-01" -> "202405"
}
export function toUsdRows(rows: Row[], fx: Record<string, number>): DisplayRow[] {
  return rows.map((r) => {
    const k = fx[periodKey(r.period)];
    return {
      period: r.period,
      tramersiz: k ? r.tramersiz / k : null,
      tramerli: r.tramerli != null && k ? r.tramerli / k : undefined,
    };
  });
}
```

Bileşende: `fxByPeriod?: Record<string, number>` prop'u; `const [unit, setUnit] = useState<"try"|"usd">("try");`
`const hasFx = fxByPeriod && Object.keys(fxByPeriod).length > 0;`
`const displayRows: DisplayRow[] = unit === "usd" && hasFx ? toUsdRows(rows, fxByPeriod!) : rows;`
Y ekseni + tooltip + tablo biçimleyicisi `unit`'e göre `formatUsd`/`formatCurrency`. Eksende:
```tsx
tickFormatter={(v: number) => unit === "usd" ? `$${Math.round(v / 1000)}B` : `₺${Math.round(v / 1000)}B`}
```
`hasFx` ise "Detay göster" butonunun yanına `₺|$` segmented toggle ekle (ChartSwitcher stiliyle). `values`/`paddedYDomain` `displayRows` üzerinden hesaplanır (null'lar `.filter` ile düşer — mevcut desen).

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run components/ValueChart.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd tramerli && git add components/ValueChart.tsx components/ValueChart.test.tsx && \
git commit -m "feat(chart): ValueChart ₺/$ birim toggle + saf USD dönüşümü"
```

---

### Task 15: FX'i leaf zincirine geçir (`tramerli`)

**Files:**
- Modify: `tramerli/app/hesapla/[year]/[brand]/[model]/page.tsx` (server: getFxMap)
- Modify: `tramerli/components/VehicleCalculator.tsx` (fx fetch/prop → ChartSwitcher)
- Modify: `tramerli/components/ChartSwitcher.tsx` (fxByPeriod forward)
- Test: `tramerli/components/ChartSwitcher.test.tsx` (yoksa oluştur — forward assert)

**Interfaces:**
- Consumes: `getFxMap` (Task 13), `ValueChart` `fxByPeriod` (Task 14).
- Produces: leaf sayfası `fxByPeriod`'ı `VehicleCalculator → ChartSwitcher → ValueChart` boyunca geçirir. Standalone `/hesapla` calculator'ı fx'i client'tan `getFx()` ile çeker.

- [ ] **Step 1: Write the failing test** (`ChartSwitcher.test.tsx` — fxByPeriod ValueChart'a ulaşır)

```tsx
import { render, screen } from "@testing-library/react";
import { ChartSwitcher } from "./ChartSwitcher";

it("fxByPeriod verilince ₺/$ toggle görünür", () => {
  const history = [
    { period: "2024-04-01", price: 300000, valid_from: "2024-04-01", valid_to: "2024-05-01" },
    { period: "2024-05-01", price: 330000, valid_from: "2024-05-01", valid_to: "2024-06-01" },
  ];
  render(<ChartSwitcher history={history} fxByPeriod={{ "202404": 32, "202405": 33 }} />);
  expect(screen.getByRole("button", { name: "$" })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd tramerli && npx vitest run components/ChartSwitcher.test.tsx`
Expected: FAIL — `fxByPeriod` bilinmiyor / `$` butonu yok.

- [ ] **Step 3: Forward `fxByPeriod` in `ChartSwitcher`**

`ChartSwitcher` prop'una `fxByPeriod?: Record<string, number>` ekle ve **iki** `<ValueChart .../>` çağrısına geçir:
```tsx
export function ChartSwitcher({
  history, series, yearPrices, highlightYear, fxByPeriod,
}: {
  history: MonthPrice[]; series?: MonthValue[]; yearPrices?: YearPrice[]; highlightYear?: number;
  fxByPeriod?: Record<string, number>;
}) {
  // ...
  if (!hasAge && hasZaman) return <ValueChart history={history} series={series} fxByPeriod={fxByPeriod} />;
  // ... ve segmented görünümdeki zaman dalında da:
  <ValueChart history={history} series={series} fxByPeriod={fxByPeriod} />
```

- [ ] **Step 4: Fetch/pass fx in `VehicleCalculator`**

Prop ekle `fxByPeriod?: Record<string, number>` ve history-fetch effect'inin ikizinde client fallback:
```tsx
import { getPriceHistory, getFx, /* ... */ } from "@/lib/api";
// ...
const [fx, setFx] = useState<Record<string, number>>(fxByPeriod ?? {});
useEffect(() => {
  if (fxByPeriod && Object.keys(fxByPeriod).length > 0) return;
  let active = true;
  getFx().then((m) => active && setFx(m)).catch(() => {});
  return () => { active = false; };
}, [fxByPeriod]);
// ChartSwitcher render'ına: fxByPeriod={fx}
```

- [ ] **Step 5: Provide fx from the leaf server page**

`page.tsx`: `import { getFxMap } from "@/lib/catalog";` ve `Promise.all`'a ekle:
```tsx
const [catalogModels, priceHistory, yearPrices, fxByPeriod] = await Promise.all([
  getCatalogModels(v.year, v.brand.slug),
  getPriceHistory(v.year, v.brand.slug, v.model.slug),
  getModelYearPrices(v.brand.code, v.model.code),
  getFxMap(),
]);
// VehicleCalculator'a: fxByPeriod={fxByPeriod}
```
`VehicleCalculator` içindeki `ChartSwitcher`'a `fxByPeriod` prop'unu ilet (mevcut ChartSwitcher render satırına ekle).

- [ ] **Step 6: Run tests to verify they pass**

Run: `cd tramerli && npx vitest run components/ChartSwitcher.test.tsx components/VehicleCalculator.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
cd tramerli && git add "app/hesapla/[year]/[brand]/[model]/page.tsx" components/VehicleCalculator.tsx components/ChartSwitcher.test.tsx components/ChartSwitcher.tsx && \
git commit -m "feat(leaf): TSB değer grafiğine USD (₺/\$) birim toggle'ı bağla"
```

---

## Kapanış — bütünsel doğrulama

- [ ] **Full test suite:** `cd tramerli && npm test` → tümü yeşil; `cd tramerli-ingest && npx vitest run` → yeşil.
- [ ] **Lint:** `cd tramerli && npm run lint`.
- [ ] **Görsel doğrulama (`/run` veya `npm run dev`):** local D1 backfill'li (Task 4 Step 7) iken:
  1. `/bul/dolar-bazinda-deger-koruyan-araclar` — switch `USD` aktif, satırlar `USD ±%` + `nom ±%`, disclaimer TCMB.
  2. Switch `Enflasyon` → `/bul/reel-degerini-koruyan-araclar`, aynı araç sırası, `reel ±%`.
  3. Bir leaf (`/hesapla/2020/ford/focus`) → grafikte `₺|$` toggle; `$`'a basınca eksen `$…`, değerler dolara döner.
  4. OG: `/api/og?preset=dolar-bazinda-deger-koruyan-araclar` → `$`/USD etiketli kart.
- [ ] **Hub + sitemap otomatik kapsama:** `/bul` menüsünde ve `sitemap` çıktısında 2 yeni USD slug'ı görünür (`FINDER_PRESETS`/`PRESET_SLUGS` üzerinden otomatik). `/bul` menüsü şişmiş görünürse USD'leri reel ailesi altında ikinci satır olarak grupla (spec §3 "final review detayı" — `app/bul/page.tsx` menü render'ı; kozmetik, yalnız gerekirse).
- [ ] **Prod migration + backfill:** `npm run migrate` (veya deploy CI) + prod `fx-backfill` ops çağrısı (Task 4 Step 7), sonra deploy.

## Kapsam dışı (v1 — spec ile aynı)
EUR; leaf reel-₺ çizgisi; USD için yaş-bazlı preset'ler; ROADMAP Faz C (COICOP oto alt-endeksi).
