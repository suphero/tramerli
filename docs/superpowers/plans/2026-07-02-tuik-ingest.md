# TÜİK İstatistik — Plan 1: Ingest — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** TÜİK SDMX API'sinden aylık yeni kayıt / devir / kaydı silinen serilerini günlük cron'la D1 `vehicle_stats` tablosuna akıt; prod ilk dolumu yap.

**Architecture:** `tramerli` reposuna additive migration (`vehicle_stats`); `tramerli-ingest`'e `src/tuik.ts` (cpi/tsb kalıbında: saf parse + doğrudan-fetch fonksiyonları), `write.ts`'e chunked `INSERT OR REPLACE`, `run.ts`'e izole TÜİK adımı, `index.ts`'e log + Bearer-korumalı manuel tetik ucu (`POST /__run` — prod ilk dolum ve ops için).

**Tech Stack:** Cloudflare Workers (cron `23 5 * * *` mevcut), D1, Vitest + better-sqlite3 D1 shim (`test-support/d1-sqlite.mjs`), gerçek SDMX-JSON fixture'ları.

**Spec:** `docs/superpowers/plans`in kardeşi `docs/superpowers/specs/2026-07-02-tuik-istatistik-sayfalari-design.md` (tramerli reposunda) — gereksinim kaynağı.

## Global Constraints

- İki repo: Task 1 `tramerli`'de (migration, MAIN'e commit — tek additive dosya, spec onaylı); Task 2-5 `tramerli-ingest`'te (branch `tuik-stats`).
- Token: `POST https://giris.tuik.gov.tr/realms/web/protocol/openid-connect/token`, form: `grant_type=password`, `client_id=nsi-ws-consumer`, `api_key={TUIK_API_KEY}`; ömür 300 sn → her koşuda taze.
- Veri: `GET https://nsiws.tuik.gov.tr/rest/data/TR,{DATAFLOW},/all`, header **`Accept: application/vnd.sdmx.data+json; version=1.0`** (birebir bu string — versiyonsuz 400/406).
- Parse kuralları: `AY` id'sinde `_` varsa atla (kümülatif); `REF_AREA` boyutu varsa yalnız id `TR`; `INDICATOR` eşlemesi dışındakiler ve `ARAC_TUR_MAP` dışı kodlar sessizce atlanır; `TIME_PERIOD "YYYY-MM"` → `period = y*100+m`.
- Eşlemeler: `U_TKYMKTS→yeni_kayit`, `U_TKSMKTS→kayit_silinen`, `U_DYMKTS→devir`;
  `_T→toplam, 1→otomobil, 2→minibus, 3→otobus, 4→kamyonet, 5→kamyon, 6→motosiklet, 7→ozel_amacli, 9→traktor`.
- Yazma: `INSERT OR REPLACE` (TÜİK revizyonları yansır — CPI'ın append-only'sinin AKSİNE, bilinçli).
- TÜİK hatası TSB/EVDS'yi ETKİLEMEZ (adım try/catch ile izole; hata status'a yazılır, loglanır).
- `TUIK_API_KEY` yoksa adım `skipped` (EVDS deseni). Lokal anahtar `.dev.vars`'ta mevcut.
- Her task sonunda: testler + commit; ingest'te lint script'i yok — `npx vitest run` + `npx tsc --noEmit` (tsconfig mevcut). Commit footer: `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.
- TDD: kırmızı test önce, kırıldığını GÖR.
- Fixture gerçekleri (test assertion'ları için sabit): kayıt fixture'ında `yeni_kayit/toplam/202605=159623` ve `202601=144620`; devir fixture'ında `devir/toplam/202605=752150`, `devir/otomobil/202605=503057`; REF_AREA Türkiye id'si `TR` (il kodları `TR100` vb.).

---

### Task 1: `vehicle_stats` migration (tramerli reposu)

**Files:**
- Create: `/Users/suphero/Projects/suphero/tramerli/tramerli/d1/migrations/0003_vehicle_stats.sql`

**Interfaces:**
- Produces: D1'de `vehicle_stats(metric TEXT, vehicle_type TEXT, period INTEGER, value INTEGER, PRIMARY KEY(metric, vehicle_type, period))` — Task 3'ün yazacağı, Plan 2'nin okuyacağı tablo.

- [ ] **Step 1: Migration dosyasını yaz:**

```sql
-- TÜİK aylık taşıt istatistikleri (yeni kayıt / devir / kaydı silinen), taşıt türü
-- kırılımıyla. tramerli-ingest günlük cron'u INSERT OR REPLACE ile yazar (TÜİK
-- revizyonları yansır); frontend /istatistikler sayfaları okur.
-- Kaynak: TÜİK SDMX API (DF_MOTORLU_KARA_TASIT_KAYDI_V1, DF_MOTORLU_KARA_TASIT_DEVRI_YAPILAN_V3).
CREATE TABLE vehicle_stats (
    metric       TEXT    NOT NULL,  -- 'yeni_kayit' | 'devir' | 'kayit_silinen'
    vehicle_type TEXT    NOT NULL,  -- 'toplam' | 'otomobil' | 'minibus' | 'otobus' | 'kamyonet' | 'kamyon' | 'motosiklet' | 'ozel_amacli' | 'traktor'
    period       INTEGER NOT NULL,  -- YYYYMM
    value        INTEGER NOT NULL,
    PRIMARY KEY (metric, vehicle_type, period)
);
```

- [ ] **Step 2: Lokal ve prod D1'e uygula** (tramelli reposundan; wrangler auth mevcut):

```bash
cd /Users/suphero/Projects/suphero/tramerli/tramerli
npx wrangler d1 migrations apply tramerli --local
npx wrangler d1 migrations apply tramerli --remote
```

Beklenen: her ikisinde `0003_vehicle_stats.sql` "✅". (CREATE TABLE additive — mevcut veriye dokunmaz.)

- [ ] **Step 3: Doğrula:**

```bash
npx wrangler d1 execute tramerli --remote --command "SELECT name FROM sqlite_master WHERE name='vehicle_stats'"
```

Beklenen: `vehicle_stats` satırı.

- [ ] **Step 4: Commit (tramerli, main):**

```bash
git add d1/migrations/0003_vehicle_stats.sql
git commit -m "feat(d1): vehicle_stats tablosu — TÜİK aylık taşıt istatistikleri"
```

---

### Task 2: `parseSdmxStats` + akış sabitleri (ingest reposu, TDD)

**Files:**
- Modify: `/Users/suphero/Projects/suphero/tramerli/tramerli-ingest/test-support/schema.sql` (sona `vehicle_stats` CREATE'i — Task 1'dekiyle birebir, başındaki üç açıklama satırı dahil edilmeden tablo bloğu + tek satır "mirror" notu)
- Create: `src/tuik.ts`, `src/tuik.test.ts` (ingest reposunda)
- Commit edilecek fixture'lar: `test-support/fixtures/tuik-kayit.json` (217KB) ve `test-support/fixtures/tuik-devir.json` (2.7MB) — **zaten diskte** (bootstrap kopyaladı); commit'e dahil edilirler (veri worker'ı reposunda kabul edilir boyut).

**Interfaces:**
- Produces:
  `type StatRow = { metric: string; vehicleType: string; period: number; value: number }`;
  `type TuikFlow = { dataflow: string; metricByIndicator: Record<string, string> }`;
  `const TUIK_FLOWS: TuikFlow[]` (iki akış, Global Constraints'teki eşlemelerle);
  `const ARAC_TUR_MAP: Record<string, string>`;
  `parseSdmxStats(body: string, flow: TuikFlow): StatRow[]`.

- [ ] **Step 1: Branch aç** — `cd /Users/suphero/Projects/suphero/tramerli/tramerli-ingest && git checkout -b tuik-stats`

- [ ] **Step 2: Kırmızı testleri yaz** — `src/tuik.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseSdmxStats, TUIK_FLOWS } from "./tuik";

const kayit = readFileSync("test-support/fixtures/tuik-kayit.json", "utf8");
const devir = readFileSync("test-support/fixtures/tuik-devir.json", "utf8");
const kayitFlow = TUIK_FLOWS.find((f) => f.dataflow === "DF_MOTORLU_KARA_TASIT_KAYDI_V1")!;
const devirFlow = TUIK_FLOWS.find((f) => f.dataflow === "DF_MOTORLU_KARA_TASIT_DEVRI_YAPILAN_V3")!;

describe("parseSdmxStats — kayıt akışı", () => {
  const rows = parseSdmxStats(kayit, kayitFlow);
  it("pins known monthly values (tekil-ay serileri)", () => {
    expect(rows).toContainEqual({ metric: "yeni_kayit", vehicleType: "toplam", period: 202605, value: 159623 });
    expect(rows).toContainEqual({ metric: "yeni_kayit", vehicleType: "toplam", period: 202601, value: 144620 });
  });
  it("emits both indicators as separate metrics", () => {
    const metrics = new Set(rows.map((r) => r.metric));
    expect(metrics).toEqual(new Set(["yeni_kayit", "kayit_silinen"]));
  });
  it("skips cumulative AY slices — (metric,type,period) benzersiz", () => {
    const keys = rows.map((r) => `${r.metric}|${r.vehicleType}|${r.period}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("maps ARAC_TUR codes to Turkish slugs", () => {
    const types = new Set(rows.map((r) => r.vehicleType));
    expect(types).toContain("otomobil");
    expect(types).toContain("motosiklet");
    expect(types).toContain("toplam");
    for (const t of types) expect(t).toMatch(/^[a-z_]+$/);
  });
});

describe("parseSdmxStats — devir akışı (81 il filtrelenir)", () => {
  const rows = parseSdmxStats(devir, devirFlow);
  it("pins known Türkiye-total values", () => {
    expect(rows).toContainEqual({ metric: "devir", vehicleType: "toplam", period: 202605, value: 752150 });
    expect(rows).toContainEqual({ metric: "devir", vehicleType: "otomobil", period: 202605, value: 503057 });
  });
  it("keeps only REF_AREA=TR — il satırı sızmaz (benzersizlik bunu da kanıtlar)", () => {
    const keys = rows.map((r) => `${r.metric}|${r.vehicleType}|${r.period}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("period biçimi YYYYMM", () => {
    for (const r of rows.slice(0, 50)) {
      expect(r.period).toBeGreaterThan(200000);
      expect(r.period % 100).toBeGreaterThanOrEqual(1);
      expect(r.period % 100).toBeLessThanOrEqual(12);
    }
  });
});
```

- [ ] **Step 3: Kırıldığını gör** — `npx vitest run src/tuik.test.ts` → FAIL (modül yok).

- [ ] **Step 4: Implementasyon** — `src/tuik.ts` (yalnız parse + sabitler; fetch fonksiyonları Task 4'te aynı dosyaya eklenecek):

```ts
// TÜİK SDMX-JSON aylık taşıt istatistikleri. Spec:
// docs/superpowers/specs/2026-07-02-tuik-istatistik-sayfalari-design.md (tramerli reposu).
// cpi.ts kalıbı: parse saf ve fixture'la test edilir; fetch ayrı fonksiyonlarda.

export type StatRow = { metric: string; vehicleType: string; period: number; value: number };
export type TuikFlow = { dataflow: string; metricByIndicator: Record<string, string> };

export const TUIK_FLOWS: TuikFlow[] = [
  {
    dataflow: "DF_MOTORLU_KARA_TASIT_KAYDI_V1",
    metricByIndicator: { U_TKYMKTS: "yeni_kayit", U_TKSMKTS: "kayit_silinen" },
  },
  {
    dataflow: "DF_MOTORLU_KARA_TASIT_DEVRI_YAPILAN_V3",
    metricByIndicator: { U_DYMKTS: "devir" },
  },
];

export const ARAC_TUR_MAP: Record<string, string> = {
  _T: "toplam", "1": "otomobil", "2": "minibus", "3": "otobus", "4": "kamyonet",
  "5": "kamyon", "6": "motosiklet", "7": "ozel_amacli", "9": "traktor",
};

type SdmxDim = { id: string; values: { id: string }[] };
type SdmxDoc = {
  data: {
    structure: { dimensions: { series: SdmxDim[]; observation: SdmxDim[] } };
    dataSets: { series: Record<string, { observations: Record<string, [string, ...unknown[]]> }> }[];
  };
};

/** SDMX-JSON gövdesini StatRow listesine çevirir. Kurallar (spec'ten):
 *  AY id'sinde "_" olan kümülatif dilimler atlanır; REF_AREA boyutu varsa yalnız
 *  id="TR"; eşleme dışı INDICATOR/ARAC_TUR kodları sessizce atlanır. */
export function parseSdmxStats(body: string, flow: TuikFlow): StatRow[] {
  const doc = JSON.parse(body) as SdmxDoc;
  const sdims = doc.data.structure.dimensions.series;
  const timeVals = doc.data.structure.dimensions.observation[0].values.map((v) => v.id);
  const dimIdx = new Map(sdims.map((d, i) => [d.id, i]));

  const at = (key: number[], dim: string): string | null => {
    const i = dimIdx.get(dim);
    if (i === undefined) return null;
    return sdims[i].values[key[i]]?.id ?? null;
  };

  const out: StatRow[] = [];
  for (const [seriesKey, series] of Object.entries(doc.data.dataSets[0].series)) {
    const key = seriesKey.split(":").map(Number);
    const ay = at(key, "AY");
    if (ay !== null && ay.includes("_")) continue;           // kümülatif dilim
    const area = at(key, "REF_AREA");
    if (area !== null && area !== "TR") continue;            // il satırı
    const indicator = at(key, "INDICATOR");
    const metric = indicator === null
      ? Object.values(flow.metricByIndicator)[0]
      : flow.metricByIndicator[indicator];
    if (!metric) continue;                                   // eşleme dışı indicator
    const tur = at(key, "ARAC_TUR");
    const vehicleType = tur === null ? "toplam" : ARAC_TUR_MAP[tur];
    if (!vehicleType) continue;                              // eşleme dışı tür
    for (const [obsIdx, obs] of Object.entries(series.observations)) {
      const t = timeVals[Number(obsIdx)];                    // "YYYY-MM"
      if (!t || t.length < 7) continue;
      const y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
      if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) continue;
      const value = Number.parseInt(String(obs[0]), 10);
      if (Number.isNaN(value)) continue;
      out.push({ metric, vehicleType, period: y * 100 + m, value });
    }
  }
  return out;
}
```

- [ ] **Step 5: Geçtiğini gör** — `npx vitest run src/tuik.test.ts` → PASS (tümü).

- [ ] **Step 6: Schema fixture'ını aynala** — `test-support/schema.sql` sonuna:

```sql
-- Mirror: tramelli d1/migrations/0003_vehicle_stats.sql
CREATE TABLE vehicle_stats (
    metric       TEXT    NOT NULL,
    vehicle_type TEXT    NOT NULL,
    period       INTEGER NOT NULL,
    value        INTEGER NOT NULL,
    PRIMARY KEY (metric, vehicle_type, period)
);
```

- [ ] **Step 7: Kapı + commit**

```bash
npx vitest run && npx tsc --noEmit
git add src/tuik.ts src/tuik.test.ts test-support/schema.sql test-support/fixtures/
git commit -m "feat(tuik): SDMX-JSON parse — tekil-ay/TR filtreleri, kod eşlemeleri (gerçek fixture'larla)"
```

---

### Task 3: `writeVehicleStats` (ingest, TDD)

**Files:**
- Modify: `src/write.ts` (sona yeni fonksiyon)
- Modify: `src/write.test.ts` (yeni describe)

**Interfaces:**
- Consumes: `StatRow` (Task 2), mevcut `runChunked` (write.ts içinde, dosya-özel yardımcı).
- Produces: `writeVehicleStats(db: D1Database, rows: StatRow[]): Promise<number>` — yazılan satır sayısı (REPLACE; rows.length döner).

- [ ] **Step 1: Kırmızı test** — `src/write.test.ts`'e ekle (dosyanın mevcut makeTestD1/schema kullanımına uy):

```ts
import { writeVehicleStats } from "./write";

describe("writeVehicleStats", () => {
  it("inserts rows and REPLACEs on the same (metric,type,period) key", async () => {
    const db = makeTestD1(schema);
    const n1 = await writeVehicleStats(db, [
      { metric: "devir", vehicleType: "toplam", period: 202605, value: 752150 },
      { metric: "devir", vehicleType: "otomobil", period: 202605, value: 503057 },
    ]);
    expect(n1).toBe(2);
    const n2 = await writeVehicleStats(db, [
      { metric: "devir", vehicleType: "toplam", period: 202605, value: 999999 }, // revizyon
    ]);
    expect(n2).toBe(1);
    const rows = await db.prepare("SELECT metric, vehicle_type, period, value FROM vehicle_stats ORDER BY vehicle_type").bind().all();
    expect(rows.results).toEqual([
      { metric: "devir", vehicle_type: "otomobil", period: 202605, value: 503057 },
      { metric: "devir", vehicle_type: "toplam", period: 202605, value: 999999 },
    ]);
  });
  it("handles thousands of rows via chunking without param-limit errors", async () => {
    const db = makeTestD1(schema);
    const many = Array.from({ length: 2500 }, (_, i) => ({
      metric: "yeni_kayit", vehicleType: "toplam", period: 200001 + i, value: i,
    }));
    expect(await writeVehicleStats(db, many)).toBe(2500);
    const c = await db.prepare("SELECT COUNT(*) AS n FROM vehicle_stats").bind().first();
    expect(c.n).toBe(2500);
  });
});
```

(Not: test dosyası `schema`'yı zaten `test-support/schema.sql`'den okuyorsa aynen kullan; okumuyorsa dosyanın kendi kalıbındaki yükleme biçimini takip et.)

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run src/write.test.ts` → FAIL (export yok).

- [ ] **Step 3: Implementasyon** — `src/write.ts` sonuna:

```ts
import type { StatRow } from "./tuik";

/** TÜİK istatistik satırları — INSERT OR REPLACE (TÜİK revizyonları yansır;
 *  CPI'ın append-only'sinin aksine bilinçli). Yazılan satır sayısını döner. */
export async function writeVehicleStats(db: D1Database, rows: StatRow[]): Promise<number> {
  if (rows.length === 0) return 0;
  await runChunked(db, "INSERT OR REPLACE INTO vehicle_stats (metric, vehicle_type, period, value)", 4,
    rows.map((r) => [r.metric, r.vehicleType, r.period, r.value]), "");
  return rows.length;
}
```

(`import type` satırı dosyanın başındaki mevcut import bloğuna gider.)

- [ ] **Step 4: Geçtiğini gör** — `npx vitest run src/write.test.ts` → PASS.

- [ ] **Step 5: Kapı + commit**

```bash
npx vitest run && npx tsc --noEmit
git add src/write.ts src/write.test.ts
git commit -m "feat(tuik): writeVehicleStats — chunked INSERT OR REPLACE"
```

---

### Task 4: fetch fonksiyonları + run/index entegrasyonu + `/__run` ucu (ingest, TDD)

**Files:**
- Modify: `src/tuik.ts` (fetch fonksiyonları eklenir)
- Modify: `src/tuik.test.ts` (fetch testleri)
- Modify: `src/run.ts` (Deps + TÜİK adımı + dönüş tipi)
- Modify: `src/run.test.ts` (tuikKey: "" ile mevcut testler; bir skipped assert'i)
- Modify: `src/index.ts` (Env + log + `makeDeps` + `fetch` handler)

**Interfaces:**
- Produces:
  `fetchTuikToken(apiKey: string): Promise<string>`;
  `fetchTuikFlow(token: string, dataflow: string): Promise<string>` (SDMX-JSON gövdesi);
  `type TuikStatus = { skipped: true } | { skipped: false; error?: string; flows: { dataflow: string; rows: number }[]; written: number; maxPeriod: number | null }`;
  `Deps`'e `tuikKey: string`; `runIngest` dönüşüne `tuik: TuikStatus`;
  Worker'a `POST /__run` (Bearer `TUIK_API_KEY`) — tüm ingest'i çalıştırıp status JSON'u döner.

- [ ] **Step 1: Kırmızı testler.** `src/tuik.test.ts`'e fetch testleri:

```ts
import { vi, afterEach } from "vitest";
import { fetchTuikToken, fetchTuikFlow } from "./tuik";

afterEach(() => vi.unstubAllGlobals());

describe("fetchTuikToken", () => {
  it("posts the password-grant form and returns access_token", async () => {
    const fm = vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: "tok123" }), { status: 200 }));
    vi.stubGlobal("fetch", fm);
    expect(await fetchTuikToken("key-1")).toBe("tok123");
    const [url, init] = fm.mock.calls[0];
    expect(url).toBe("https://giris.tuik.gov.tr/realms/web/protocol/openid-connect/token");
    const body = init.body as URLSearchParams;
    expect(body.get("grant_type")).toBe("password");
    expect(body.get("client_id")).toBe("nsi-ws-consumer");
    expect(body.get("api_key")).toBe("key-1");
  });
  it("throws on non-200", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("no", { status: 401 })));
    await expect(fetchTuikToken("k")).rejects.toThrow("401");
  });
});

describe("fetchTuikFlow", () => {
  it("GETs the dataflow with bearer + pinned Accept header", async () => {
    const fm = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fm);
    await fetchTuikFlow("tok", "DF_X");
    const [url, init] = fm.mock.calls[0];
    expect(url).toBe("https://nsiws.tuik.gov.tr/rest/data/TR,DF_X,/all");
    expect(init.headers["Authorization"]).toBe("Bearer tok");
    expect(init.headers["Accept"]).toBe("application/vnd.sdmx.data+json; version=1.0");
  });
});
```

`src/run.test.ts`: mevcut `runIngest` çağrılarına `tuikKey: ""` ekle (Deps genişliyor) + yeni test:

```ts
it("tuik: skipped when no key", async () => {
  // dosyadaki mevcut minimal-Deps kurulum kalıbını kullan; tuikKey: ""
  // (mevcut bir testin sonucundan) expect(result.tuik).toEqual({ skipped: true });
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run src/tuik.test.ts src/run.test.ts` → FAIL (export/prop yok).

- [ ] **Step 3: Implementasyon.** `src/tuik.ts` sonuna:

```ts
export async function fetchTuikToken(apiKey: string): Promise<string> {
  const res = await fetch("https://giris.tuik.gov.tr/realms/web/protocol/openid-connect/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "password", client_id: "nsi-ws-consumer", api_key: apiKey }),
  });
  if (!res.ok) throw new Error(`tuik token → ${res.status}`);
  const doc = (await res.json()) as { access_token?: string };
  if (!doc.access_token) throw new Error("tuik token: access_token yok");
  return doc.access_token;
}

export async function fetchTuikFlow(token: string, dataflow: string): Promise<string> {
  const res = await fetch(`https://nsiws.tuik.gov.tr/rest/data/TR,${dataflow},/all`, {
    // Versiyonsuz Accept 400/406 verir — bu string sabit (spec).
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.sdmx.data+json; version=1.0" },
  });
  if (!res.ok) throw new Error(`tuik ${dataflow} → ${res.status}`);
  return res.text();
}
```

`src/run.ts`: import'lara `import { fetchTuikToken, fetchTuikFlow, parseSdmxStats, TUIK_FLOWS, type StatRow } from "./tuik";` ve `writeVehicleStats`'ı write import'una ekle. `Deps`'e `tuikKey: string;`. Tip:

```ts
export type TuikStatus =
  | { skipped: true }
  | { skipped: false; error?: string; flows: { dataflow: string; rows: number }[]; written: number; maxPeriod: number | null };
```

EVDS bloğunun ardına (return'den önce):

```ts
  // --- TÜİK taşıt istatistikleri ---
  let tuik: TuikStatus = { skipped: true };
  if (deps.tuikKey) {
    try {
      const token = await fetchTuikToken(deps.tuikKey);
      const flows: { dataflow: string; rows: number }[] = [];
      const all: StatRow[] = [];
      for (const f of TUIK_FLOWS) {
        const body = await fetchTuikFlow(token, f.dataflow);
        const rows = parseSdmxStats(body, f);
        flows.push({ dataflow: f.dataflow, rows: rows.length });
        all.push(...rows);
      }
      const written = await writeVehicleStats(db, all);
      let maxPeriod: number | null = null;
      for (const r of all) if (maxPeriod === null || r.period > maxPeriod) maxPeriod = r.period;
      tuik = { skipped: false, flows, written, maxPeriod };
    } catch (e) {
      // Kaynak izolasyonu: TÜİK hatası TSB/EVDS sonuçlarını düşürmez (spec).
      tuik = { skipped: false, error: String(e), flows: [], written: 0, maxPeriod: null };
    }
  }
```

ve dönüş: `return { monthsWritten, cpiWritten, tsb: {...}, evds, tuik };` (dönüş tipine `tuik: TuikStatus`).

`src/index.ts`: Env'e `TUIK_API_KEY: string;`. Deps kurulumu `scheduled` ile `/__run` arasında ortaklaşır:

```ts
function makeDeps(env: Env, now: Date) {
  return {
    now,
    base: "https://tsb.org.tr",
    evdsKey: env.EVDS_API_KEY,
    tuikKey: env.TUIK_API_KEY,
    months: 3,
    fetchText: async (url: string) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`GET ${url} → ${r.status}`);
      return r.text();
    },
    fetchBytes: async (url: string) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`GET ${url} → ${r.status}`);
      return r.arrayBuffer();
    },
  };
}
```

`scheduled` bu helper'ı kullanır (davranış aynı) + log satırı ekler:

```ts
    const tuik = result.tuik;
    console.log(tuik.skipped
      ? "tuik: skipped (no API key)"
      : tuik.error
        ? `tuik: ERROR ${tuik.error}`
        : `tuik: ${tuik.flows.map((f) => `${f.dataflow}=${f.rows}`).join(", ")} → ${tuik.written} satır (max dönem ${tuik.maxPeriod})`);
```

Yeni fetch handler (default export'a eklenir — prod ilk dolum + ops manuel tetik):

```ts
  async fetch(req: Request, env: Env): Promise<Response> {
    // Manuel tetik (ilk dolum/ops): Bearer TUIK_API_KEY ile korunur.
    const u = new URL(req.url);
    if (req.method !== "POST" || u.pathname !== "/__run") return new Response("not found", { status: 404 });
    if (!env.TUIK_API_KEY || req.headers.get("authorization") !== `Bearer ${env.TUIK_API_KEY}`) {
      return new Response("unauthorized", { status: 401 });
    }
    const result = await runIngest(env.DB, makeDeps(env, new Date()));
    return Response.json({ tsb: result.tsb, evds: result.evds, tuik: result.tuik });
  },
```

- [ ] **Step 4: Geçtiğini gör** — `npx vitest run` → tümü PASS; `npx tsc --noEmit` temiz.

- [ ] **Step 5: Commit**

```bash
git add src/tuik.ts src/tuik.test.ts src/run.ts src/run.test.ts src/index.ts
git commit -m "feat(tuik): cron entegrasyonu + Bearer-korumalı /__run manuel tetik ucu"
```

---

### Task 5: Lokal e2e + secret + deploy + prod ilk dolum

**Files:**

- (kod değişikliği beklenmez; sorun çıkarsa BLOCKED raporla — çözümü uydurma)

- [ ] **Step 1: Lokal uçtan uca (gerçek TÜİK API + lokal D1).** Lokal D1'i hazırla ve cron'u test modunda tetikle:

```bash
cd /Users/suphero/Projects/suphero/tramerli/tramerli-ingest
npx wrangler d1 execute tramerli --local --file test-support/schema.sql
npx wrangler dev --test-scheduled &   # hazır olunca:
curl "http://localhost:8787/__scheduled?cron=23+5+*+*+*"
# dev çıktısındaki console.log'larda beklenen: "tuik: DF_...KAYDI_V1=NNNN, DF_...DEVRI...=NNNN → NNNN satır (max dönem 202605+)"
npx wrangler d1 execute tramerli --local --command "SELECT metric, COUNT(*) AS n, MAX(period) AS mx FROM vehicle_stats GROUP BY metric"
# Beklenen: 3 metrik; yeni_kayit/kayit_silinen ~2000+ satır, devir ~1500+; mx >= 202605
lsof -ti :8787 | xargs kill
```

(TSB/EVDS adımları da koşar — TSB arşive gider, EVDS anahtarı `.dev.vars`'ta yoksa skipped; normaldir.)

- [ ] **Step 2: Prod secret:**

```bash
grep TUIK_API_KEY .dev.vars | cut -d= -f2 | npx wrangler secret put TUIK_API_KEY
```

- [ ] **Step 3: Deploy + prod ilk dolum:**

```bash
npx wrangler deploy    # çıktıdaki workers.dev URL'ini not et (örn. https://tramerli-ingest.<acct>.workers.dev)
KEY=$(grep TUIK_API_KEY .dev.vars | cut -d= -f2)
curl -s -X POST -H "Authorization: Bearer $KEY" "https://tramerli-ingest.<acct>.workers.dev/__run" | head -c 600
# Beklenen: JSON içinde "tuik":{"skipped":false,...,"written":NNNN,"maxPeriod":2026xx}
# workers.dev kapalıysa (deploy çıktısında URL yoksa): `npx wrangler dev --remote` ile aynı curl'ü localhost:8787'e at (gerçek prod bindings).
```

- [ ] **Step 4: Prod D1 doğrulaması** (tramelli reposundan da olur; ingest'ten):

```bash
npx wrangler d1 execute tramerli --remote --command "SELECT metric, COUNT(*) AS n, MAX(period) AS mx FROM vehicle_stats GROUP BY metric"
# Beklenen: 3 metrik, mx >= 202605; örnek sayı: SELECT value FROM vehicle_stats WHERE metric='devir' AND vehicle_type='toplam' AND period=202605 → 752150
```

- [ ] **Step 5: Yanlış-anahtar guard'ı da doğrula:** `curl -s -o /dev/null -w "%{http_code}" -X POST -H "Authorization: Bearer yanlis" <url>/__run` → `401`.

- [ ] **Step 6: Final kapı + commit yok** (Task 5 kod üretmediyse) — ledger'a doğrulama çıktıları not edilir. Kod değişikliği gerektiyse ilgili task deseninde küçük commit at.
