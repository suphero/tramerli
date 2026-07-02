# Yaş Bazlı Değer Kaybı — Plan 1: Grafikler + Switch + İkon Butonlar

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Model leaf'ine yaş eğrisi + grafik switch'i, marka hub'ına medyan eğrisi, paylaşım butonlarını ikonlaştırıp araç başlığının sağına taşı.

**Architecture:** `lib/db.ts`'e iki dönem-kesiti sorgusu; `lib/depreciation.ts` saf yardımcılar (medyan, ardışık farklar, ortalama); `DepreciationChart` (recharts LineChart, −₺/−% tooltip); `ChartSwitcher` leaf'te ValueChart'la yer değiştirir; `ShareActionsBase`'e `variant="icons"`; `ValuationCard.actions` kaldırılır (tek tüketicisi taşınıyor).

**Tech Stack:** Next.js 16, recharts, Vitest + RTL, better-sqlite3 D1 shim.

**Spec:** `docs/superpowers/specs/2026-07-02-deger-kaybi-grafikleri-design.md` (Plan 1 bölümü + İlkeler).

## Global Constraints

- Branch: `deger-kaybi-plan1` (main'den).
- **Yalnız güncel dönem kesiti** (latestPricePeriod) — eski aylar karışmaz.
- **2 noktadan itibaren göster**; <2 → bileşen null / switch tek grafiğe düşer.
- **Miktar + oran birlikte:** `−₺180.000 (−%12,4)` biçimi (formatCurrency + formatSignedPercent).
- İşaret konvansiyonu (spec): yaşlanma yönünde `amount = price(older) − price(newer)` (negatif = kayıp), `ratio = amount / price(newer)`.
- **Adlandırma:** "yaşa göre" dili — switch butonu **"Yaşa göre değer"**, grafik başlıkları "Yıllara göre güncel değer" ailesi; "yıllık" ve "tazminat" KULLANILMAZ.
- `ShareActionsBase` default `variant="buttons"` — mevcut `components/ShareActions.test.tsx` ve `components/PresetShareActions.test.tsx` DEĞİŞMEDEN geçer (`/bul` metinli kalır).
- Her task: testler + `npm run lint && npm run typecheck` → commit (footer `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`). TDD: kırmızıyı GÖR.

---

### Task 1: Sorgular + saf yardımcılar (TDD)

**Files:**
- Modify: `lib/db.ts` (sona iki sorgu), `lib/catalog.ts` (cached sarmalayıcı), `lib/db-stats.test.ts` (yeni describe — 0001+0003 şeması zaten yükleniyor; insurance_prices 0001'de)
- Create: `lib/depreciation.ts`, `lib/depreciation.test.ts`

**Interfaces:**
- `lib/depreciation.ts` (client+server ortak, server-only YOK):
  `type YearPrice = { year: number; price: number }`;
  `medianByYear(rows: YearPrice[]): YearPrice[]`;
  `yearlyDrops(series: YearPrice[]): { newerYear: number; olderYear: number; amount: number; ratio: number }[]`;
  `avgYearlyDrop(series: YearPrice[]): { amount: number; ratio: number } | null`.
- `lib/db.ts`: `modelPricesByYear(db, brandCode: number, modelCode: number): Promise<YearPrice[]>`;
  `brandPricesByYear(db, brandCode: number): Promise<YearPrice[]>` (tüm model satırları; medyan üstte).
- `lib/catalog.ts`: `getBrandYearMedians = cache(async (brandCode: number): Promise<YearPrice[]> => cached(\`brand-year-medians-${brandCode}\`, CATALOG_TTL_SECONDS, async () => medianByYear(await svcDb.brandPricesByYear(getDb(), brandCode))))` — `medianByYear` importu `@/lib/depreciation`.

- [ ] **Step 1: Kırmızı testler.** `lib/depreciation.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { medianByYear, yearlyDrops, avgYearlyDrop } from "@/lib/depreciation";

describe("medianByYear", () => {
  it("computes per-year median (odd/even counts) sorted by year", () => {
    const rows = [
      { year: 2025, price: 100 }, { year: 2025, price: 300 }, { year: 2025, price: 200 },
      { year: 2026, price: 10 }, { year: 2026, price: 30 },
    ];
    expect(medianByYear(rows)).toEqual([
      { year: 2025, price: 200 },
      { year: 2026, price: 20 },
    ]);
  });
  it("empty → empty", () => expect(medianByYear([])).toEqual([]));
});

describe("yearlyDrops (yaşlanma yönü: eski − yeni)", () => {
  it("builds consecutive pairs with negative amounts on loss", () => {
    const s = [{ year: 2024, price: 600_000 }, { year: 2025, price: 800_000 }, { year: 2026, price: 1_000_000 }];
    expect(yearlyDrops(s)).toEqual([
      { newerYear: 2025, olderYear: 2024, amount: -200_000, ratio: -0.25 },
      { newerYear: 2026, olderYear: 2025, amount: -200_000, ratio: -0.2 },
    ]);
  });
  it("gap years produce no pair", () => {
    const s = [{ year: 2022, price: 500 }, { year: 2025, price: 900 }, { year: 2026, price: 1000 }];
    expect(yearlyDrops(s)).toEqual([
      { newerYear: 2026, olderYear: 2025, amount: -100, ratio: -0.1 },
    ]);
  });
  it("fewer than 2 points → empty", () => expect(yearlyDrops([{ year: 2026, price: 1 }])).toEqual([]));
});

describe("avgYearlyDrop", () => {
  it("averages pair amounts and ratios", () => {
    const s = [{ year: 2024, price: 600_000 }, { year: 2025, price: 800_000 }, { year: 2026, price: 1_000_000 }];
    expect(avgYearlyDrop(s)).toEqual({ amount: -200_000, ratio: -0.225 });
  });
  it("no pairs → null", () => expect(avgYearlyDrop([{ year: 2026, price: 1 }])).toBeNull());
});
```

`lib/db-stats.test.ts`'e yeni describe (dosyanın seed'ini genişlet — mevcut seed'e insurance_prices satırları ekle):

```ts
// seed()'e ekle:
//   INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
//     (3, 143, 2024, 202605, '2026-05-01', '2026-06-01', 600000),
//     (3, 143, 2025, 202605, '2026-05-01', '2026-06-01', 800000),
//     (3, 143, 2026, 202605, '2026-05-01', '2026-06-01', 1000000),
//     (3, 200, 2025, 202605, '2026-05-01', '2026-06-01', 400000),
//     (3, 143, 2025, 202604, '2026-04-01', '2026-05-01', 790000);  -- eski dönem: KESİTE GİRMEMELİ

describe("yaş kesiti sorguları", () => {
  it("modelPricesByYear: yalnız en güncel dönem, year ASC", async () => {
    const rows = await db.modelPricesByYear(D1 as never, 3, 143);
    expect(rows).toEqual([
      { year: 2024, price: 600000 },
      { year: 2025, price: 800000 },
      { year: 2026, price: 1000000 },
    ]);
  });
  it("brandPricesByYear: markanın tüm model satırları (kesit)", async () => {
    const rows = await db.brandPricesByYear(D1 as never, 3);
    expect(rows).toContainEqual({ year: 2025, price: 800000 });
    expect(rows).toContainEqual({ year: 2025, price: 400000 });
    expect(rows).not.toContainEqual({ year: 2025, price: 790000 }); // eski dönem dışarıda
  });
});
```

- [ ] **Step 2: Kırıldıklarını gör** — `npx vitest run lib/depreciation.test.ts lib/db-stats.test.ts` → FAIL'ler.

- [ ] **Step 3: Implementasyon.** `lib/depreciation.ts`:

```ts
// Yaş (model yılı) bazlı değer analizi — saf; client+server ortak (server-only YOK).
// İşaret konvansiyonu: yaşlanma yönünde fark = eski fiyat − yeni fiyat (negatif = kayıp).
export type YearPrice = { year: number; price: number };

export function medianByYear(rows: YearPrice[]): YearPrice[] {
  const byYear = new Map<number, number[]>();
  for (const r of rows) {
    const arr = byYear.get(r.year) ?? [];
    arr.push(r.price);
    byYear.set(r.year, arr);
  }
  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, prices]) => {
      prices.sort((a, b) => a - b);
      const mid = Math.floor(prices.length / 2);
      const price = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
      return { year, price };
    });
}

export type YearDrop = { newerYear: number; olderYear: number; amount: number; ratio: number };

/** Ardışık model yılı çiftleri; boşluklu yıllar çift üretmez. */
export function yearlyDrops(series: YearPrice[]): YearDrop[] {
  const sorted = [...series].sort((a, b) => a.year - b.year);
  const out: YearDrop[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const older = sorted[i - 1], newer = sorted[i];
    if (newer.year - older.year !== 1 || newer.price <= 0) continue;
    const amount = older.price - newer.price;
    out.push({ newerYear: newer.year, olderYear: older.year, amount, ratio: amount / newer.price });
  }
  return out;
}

export function avgYearlyDrop(series: YearPrice[]): { amount: number; ratio: number } | null {
  const drops = yearlyDrops(series);
  if (drops.length === 0) return null;
  const sum = drops.reduce((a, d) => ({ amount: a.amount + d.amount, ratio: a.ratio + d.ratio }), { amount: 0, ratio: 0 });
  return { amount: sum.amount / drops.length, ratio: sum.ratio / drops.length };
}
```

`lib/db.ts` sonuna (YearPrice'ı yerel tanımla — db katmanı depreciation'a bağımlı olmasın):

```ts
export type YearPriceRow = { year: number; price: number };

/** En güncel dönemde bir modelin tüm model yıllarının fiyatı (yaş eğrisi). */
export async function modelPricesByYear(
  db: D1Database, brandCode: number, modelCode: number
): Promise<YearPriceRow[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare(`SELECT year, price FROM insurance_prices
              WHERE brand_code = ? AND model_code = ? AND period = ? ORDER BY year ASC`)
    .bind(brandCode, modelCode, period).all<YearPriceRow>();
  return results;
}

/** En güncel dönemde markanın TÜM (model, yıl) fiyat satırları — medyan üst katmanda. */
export async function brandPricesByYear(db: D1Database, brandCode: number): Promise<YearPriceRow[]> {
  const period = await latestPricePeriod(db);
  if (period === null) return [];
  const { results } = await db
    .prepare(`SELECT year, price FROM insurance_prices
              WHERE brand_code = ? AND period = ? ORDER BY year ASC`)
    .bind(brandCode, period).all<YearPriceRow>();
  return results;
}
```

`lib/catalog.ts` sonuna (import: `import { medianByYear, type YearPrice } from "@/lib/depreciation";`):

```ts
export const getBrandYearMedians = cache(async (brandCode: number): Promise<YearPrice[]> => {
  return cached(`brand-year-medians-${brandCode}`, CATALOG_TTL_SECONDS, async () =>
    medianByYear(await svcDb.brandPricesByYear(getDb(), brandCode))
  );
});
```

- [ ] **Step 4: Geçtiklerini gör** → PASS. **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add lib/depreciation.ts lib/depreciation.test.ts lib/db.ts lib/db-stats.test.ts lib/catalog.ts
git commit -m "feat(yas): dönem-kesiti sorguları + medyan/fark yardımcıları"
```

---

### Task 2: `DepreciationChart` (TDD)

**Files:**
- Create: `components/DepreciationChart.tsx`, `components/DepreciationChart.test.tsx`

**Interfaces:**
- Consumes: `YearPrice`/`avgYearlyDrop` (`@/lib/depreciation`), `formatCurrency`/`formatSignedPercent` (`@/lib/format`).
- Produces: `DepreciationChart({ series, highlightYear, label, note }: { series: YearPrice[]; highlightYear?: number; label: string; note?: string })`.

- [ ] **Step 1: Kırmızı testler** — `components/DepreciationChart.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { DepreciationChart } from "@/components/DepreciationChart";

const series = [
  { year: 2024, price: 600_000 },
  { year: 2025, price: 800_000 },
  { year: 2026, price: 1_000_000 },
];

it("renders an accessible section with the summary line (amount + ratio)", () => {
  render(<DepreciationChart series={series} label="Yıllara göre güncel değer" />);
  expect(screen.getByRole("region", { name: /yıllara göre güncel değer/i })).toBeInTheDocument();
  // avg: −200.000 / −%22,5 (formatSignedPercent virgüllü, U+2212)
  expect(screen.getByText(/ortalama fark/i).textContent).toContain("−₺200.000");
  expect(screen.getByText(/ortalama fark/i).textContent).toContain("−%22,5");
});

it("renders the note when provided", () => {
  render(<DepreciationChart series={series} label="x" note="Medyan gösterge niteliğindedir." />);
  expect(screen.getByText(/gösterge niteliğindedir/i)).toBeInTheDocument();
});

it("two points render (no threshold)", () => {
  const { container } = render(
    <DepreciationChart series={series.slice(1)} label="x" />
  );
  expect(container).not.toBeEmptyDOMElement();
});

it("fewer than 2 points → nothing", () => {
  const { container } = render(<DepreciationChart series={[series[0]]} label="x" />);
  expect(container).toBeEmptyDOMElement();
});
```

- [ ] **Step 2: Kırıldıklarını gör** → FAIL (modül yok).

- [ ] **Step 3: Implementasyon** — `components/DepreciationChart.tsx`:

```tsx
"use client";

import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
} from "recharts";
import { avgYearlyDrop, type YearPrice } from "@/lib/depreciation";
import { formatCurrency, formatSignedPercent } from "@/lib/format";
import { paddedYDomain } from "@/components/ValueChart";

type Row = { year: number; price: number; prevPrice: number | null; prevYear: number | null };

type DotProps = { cx?: number; cy?: number; payload?: Row };

type ChartTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload?: Row }>;
};

function ChartTooltip({ active, payload }: ChartTooltipProps) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const diff = row.prevPrice !== null ? row.price - row.prevPrice : null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{row.year} model</div>
      <div className="tabular-nums">{formatCurrency(row.price)}</div>
      {diff !== null && row.prevPrice! > 0 && (
        <div className={"tabular-nums " + (diff < 0 ? "text-destructive" : "text-[#1F7A54]")}>
          {row.prevYear} modele göre {diff < 0 ? "−" : "+"}
          {formatCurrency(Math.abs(diff))} ({formatSignedPercent(diff / row.prevPrice!)})
        </div>
      )}
    </div>
  );
}

/** Yaş (model yılı) → güncel TSB değeri eğrisi. Yalnız güncel dönem kesiti;
 *  2 noktadan itibaren gösterilir (spec ilkeleri). */
export function DepreciationChart({
  series, highlightYear, label, note,
}: {
  series: YearPrice[]; highlightYear?: number; label: string; note?: string;
}) {
  if (!series || series.length < 2) return null;
  const sorted = [...series].sort((a, b) => a.year - b.year);
  const rows: Row[] = sorted.map((p, i) => {
    const prev = i > 0 && sorted[i - 1].year === p.year - 1 ? sorted[i - 1] : null;
    return { year: p.year, price: p.price, prevPrice: prev?.price ?? null, prevYear: prev?.year ?? null };
  });
  const yDomain = paddedYDomain(rows.map((r) => r.price));
  const avg = avgYearlyDrop(sorted);

  return (
    <section aria-label={label} className="mt-5">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="year" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
            <YAxis
              domain={yDomain} allowDataOverflow
              tickFormatter={(v: number) => `₺${Math.round(v / 1000)}B`}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={56}
            />
            <Tooltip content={<ChartTooltip />} />
            <Line
              type="monotone" dataKey="price" name={label} stroke="var(--primary)" strokeWidth={2}
              dot={(props: DotProps) => {
                const active = props.payload?.year === highlightYear;
                return (
                  <circle
                    key={props.payload?.year}
                    cx={props.cx} cy={props.cy} r={active ? 6 : 3.5}
                    fill={active ? "var(--gold)" : "var(--primary)"}
                    stroke="var(--card)" strokeWidth={active ? 2 : 1}
                  />
                );
              }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {avg && (
        <p className="mt-2 text-center text-sm text-muted-foreground">
          Ardışık yıllar arasında ortalama fark:{" "}
          <span className={"font-semibold tabular-nums " + (avg.amount < 0 ? "text-destructive" : "text-[#1F7A54]")}>
            {avg.amount < 0 ? "−" : "+"}{formatCurrency(Math.abs(Math.round(avg.amount)))} ({formatSignedPercent(avg.ratio)})
          </span>
        </p>
      )}
      {note && <p className="mt-1 text-center text-xs italic text-muted-foreground">{note}</p>}
    </section>
  );
}
```

(NOT: `paddedYDomain` `ValueChart.tsx`'ten export'lu — yeniden kullan.)

- [ ] **Step 4: Geçtiklerini gör** → PASS. **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add components/DepreciationChart.tsx components/DepreciationChart.test.tsx
git commit -m "feat(yas): DepreciationChart — model yılı eğrisi, −₺/−% tooltip + özet"
```

---

### Task 3: `ChartSwitcher` + leaf entegrasyonu (TDD)

**Files:**
- Create: `components/ChartSwitcher.tsx`, `components/ChartSwitcher.test.tsx`
- Modify: `components/VehicleCalculator.tsx` (`yearPrices` prop + ValueChart yerine ChartSwitcher), `components/VehicleCalculator.test.tsx`
- Modify: `app/hesapla/[year]/[brand]/[model]/page.tsx` (modelPricesByYear çek + prop geçir)

**Interfaces:**
- `ChartSwitcher({ history, series, yearPrices, highlightYear }: { history: MonthPrice[]; series?: MonthValue[]; yearPrices?: YearPrice[]; highlightYear?: number })` — yaş serisi <2 ise doğrudan `<ValueChart/>` (buton çubuğu yok); değilse segmented **"Araç değer değişimi"** / **"Yaşa göre değer"** (aria-pressed), seçime göre grafik.
- `VehicleCalculator` props'una `yearPrices?: YearPrice[]` eklenir; gövdede `<ValueChart history={history} series={result?.monthly} />` → `<ChartSwitcher history={history} series={result?.monthly} yearPrices={yearPrices} highlightYear={year} />`.
- Leaf `Page`: mevcut `Promise.all`'a `svc yok — doğrudan` `import { modelPricesByYear } from "@/lib/db"` DEĞİL — leaf server sayfası `getDb()` kullanmaz; `lib/catalog.ts`'e ince sarmalayıcı ekle:
  `export const getModelYearPrices = cache(async (brandCode: number, modelCode: number): Promise<YearPrice[]> => svcDb.modelPricesByYear(getDb(), brandCode, modelCode));`
  ve sayfada `getModelYearPrices(v.brand.code, v.model.code)` Promise.all'a üçüncü eleman olur; `<VehicleCalculator ... yearPrices={yearPrices} />`.

- [ ] **Step 1: Kırmızı testler.** `components/ChartSwitcher.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect } from "vitest";
import { ChartSwitcher } from "@/components/ChartSwitcher";

const history = [
  { period: "2026-04-01", price: 950_000, valid_from: "2026-04-01", valid_to: "2026-05-01" },
  { period: "2026-05-01", price: 1_000_000, valid_from: "2026-05-01", valid_to: "2026-06-01" },
];
const yearPrices = [
  { year: 2025, price: 800_000 },
  { year: 2026, price: 1_000_000 },
];

it("renders segmented buttons and switches charts", async () => {
  render(<ChartSwitcher history={history} yearPrices={yearPrices} highlightYear={2026} />);
  const zaman = screen.getByRole("button", { name: /araç değer değişimi/i });
  const yas = screen.getByRole("button", { name: /yaşa göre değer/i });
  expect(zaman).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("region", { name: /değer-zaman grafiği/i })).toBeInTheDocument();
  await userEvent.click(yas);
  expect(yas).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("region", { name: /yıllara göre güncel değer/i })).toBeInTheDocument();
});

it("falls back to ValueChart alone when age series has <2 points", () => {
  render(<ChartSwitcher history={history} yearPrices={[yearPrices[0]]} />);
  expect(screen.queryByRole("button", { name: /yaşa göre değer/i })).toBeNull();
  expect(screen.getByRole("region", { name: /değer-zaman grafiği/i })).toBeInTheDocument();
});
```

`components/VehicleCalculator.test.tsx`'e: mevcut render'lardan birine `yearPrices` verip switch butonlarının göründüğü asserti ekle (dosyanın mevcut mock/props düzeniyle).

- [ ] **Step 2: Kırıldıklarını gör** → FAIL.

- [ ] **Step 3: Implementasyon.** `components/ChartSwitcher.tsx`:

```tsx
"use client";

import { useState } from "react";
import { ValueChart } from "@/components/ValueChart";
import { DepreciationChart } from "@/components/DepreciationChart";
import type { MonthPrice, MonthValue } from "@/lib/api";
import type { YearPrice } from "@/lib/depreciation";

/** Leaf grafiği: zaman serisi (ValueChart) ↔ yaş eğrisi (DepreciationChart) arasında
 *  segmented geçiş. Yaş serisi <2 noktaysa buton çubuğu görünmez (tek grafik). */
export function ChartSwitcher({
  history, series, yearPrices, highlightYear,
}: {
  history: MonthPrice[]; series?: MonthValue[]; yearPrices?: YearPrice[]; highlightYear?: number;
}) {
  const hasAge = (yearPrices?.length ?? 0) >= 2;
  const [view, setView] = useState<"zaman" | "yas">("zaman");
  if (!hasAge) return <ValueChart history={history} series={series} />;

  const btn = (active: boolean) =>
    "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors " +
    (active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-secondary/60");

  return (
    <div>
      <div className="mt-5 flex justify-center">
        <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1">
          <button type="button" aria-pressed={view === "zaman"} className={btn(view === "zaman")}
            onClick={() => setView("zaman")}>
            Araç değer değişimi
          </button>
          <button type="button" aria-pressed={view === "yas"} className={btn(view === "yas")}
            onClick={() => setView("yas")}>
            Yaşa göre değer
          </button>
        </div>
      </div>
      {view === "zaman" ? (
        <ValueChart history={history} series={series} />
      ) : (
        <DepreciationChart series={yearPrices!} highlightYear={highlightYear} label="Yıllara göre güncel değer" />
      )}
    </div>
  );
}
```

`VehicleCalculator`: props'a `yearPrices?: YearPrice[]` (+ `import type { YearPrice } from "@/lib/depreciation";`), gövdede ValueChart satırı ChartSwitcher'la değişir (yukarıdaki imza). ValueChart importu kalkar, ChartSwitcher girer.
`lib/catalog.ts`: `getModelYearPrices` (Interfaces'teki tek satır). Leaf `page.tsx`: Promise.all üçlüye çıkar:

```tsx
  const [catalogModels, priceHistory, yearPrices] = await Promise.all([
    getCatalogModels(v.year, v.brand.slug),
    getPriceHistory(v.year, v.brand.slug, v.model.slug),
    getModelYearPrices(v.brand.code, v.model.code),
  ]);
```

ve `<VehicleCalculator ... priceHistory={priceHistory} initialTramers={initialTramers} yearPrices={yearPrices} />`.

- [ ] **Step 4: Geçtiklerini gör** → tüm suite PASS. **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add components/ChartSwitcher.tsx components/ChartSwitcher.test.tsx components/VehicleCalculator.tsx components/VehicleCalculator.test.tsx "app/hesapla/[year]/[brand]/[model]/page.tsx" lib/catalog.ts
git commit -m "feat(yas): leaf'te grafik switch'i — Araç değer değişimi / Yaşa göre değer"
```

---

### Task 4: Marka hub'ı medyan eğrisi (TDD)

**Files:**
- Modify: `app/hesapla/[year]/[brand]/page.tsx`, `app/hesapla/[year]/[brand]/page.test.tsx`

**Interfaces:**
- Consumes: `getBrandYearMedians` (Task 1), `DepreciationChart` (Task 2).

- [ ] **Step 1: Kırmızı test** — page.test.tsx'e (mevcut `vi.mock("@/lib/catalog", ...)` factory'sine `getBrandYearMedians: vi.fn().mockResolvedValue([{ year: 2024, price: 500000 }, { year: 2025, price: 650000 }, { year: 2026, price: 800000 }])` ekle):

```tsx
it("brand hub renders the median depreciation chart", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) });
  render(ui);
  expect(screen.getByRole("region", { name: /markanın yıllara göre medyan değeri/i })).toBeInTheDocument();
  expect(screen.getByText(/gösterge niteliğindedir/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Kırıldığını gör** → FAIL.

- [ ] **Step 3: Implementasyon** — brand hub sayfasında: import `getBrandYearMedians` + `DepreciationChart`; mevcut `Promise.all`'a (veya paralel çağrıya) `getBrandYearMedians(brandItem.code)` ekle — DİKKAT: `brandItem` redirect guard'ından sonra kesinleşiyor; medyan çağrısı guard SONRASI ayrı `await` olabilir (kod netliği > mikro-paralellik; hub cached zaten). Stat kutusunun altına:

```tsx
      <DepreciationChart
        series={yearMedians}
        label="Markanın yıllara göre medyan değeri"
        note="Model karması yıldan yıla değişir; medyan gösterge niteliğindedir."
      />
```

(bileşen <2 noktada null — koşul gerekmez).

- [ ] **Step 4: Geçtiğini gör** → PASS. **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add "app/hesapla/[year]/[brand]/page.tsx" "app/hesapla/[year]/[brand]/page.test.tsx"
git commit -m "feat(yas): marka hub'ında yıllara göre medyan değer eğrisi"
```

---

### Task 5: İkon paylaşım butonları — başlık sağına (TDD)

**Files:**
- Modify: `components/ShareActions.tsx` (Base'e `variant` + ShareActions'a pass-through), `components/VehicleCalculator.tsx` (ikonlar başlığa; ValuationCard actions kalkar), `app/hesapla/page.tsx` (aynı), `components/ValuationCard.tsx` (`actions` prop KALDIRILIR)
- Create: `components/ShareActionsIcons.test.tsx` (yeni testler — mevcut ShareActions.test.tsx'e DOKUNULMAZ)

**Interfaces:**
- `ShareActionsBase` props'una `variant?: "buttons" | "icons"` (default `"buttons"`; buttons yolu bire bir mevcut JSX). `ShareActions` (araç sarmalayıcı) props'una da `variant?` eklenir ve Base'e geçirilir. `PresetShareActions` değişmez (buttons).
- `icons` görünümü: `size="icon"` `variant="ghost"` üç Button — sıra: kopyala (`Link2`→2 sn `Check`), indir (`Download`; hata durumunda `text-destructive` sınıfı + `title` hata metni), paylaş (`Share2`, yalnız canNative). Her butonda Türkçe `aria-label` + `title`. İndirme inline hata paragrafı icons'ta render EDİLMEZ (title + renk taşır; kompaktlık).
- Yerleşim: `VehicleCalculator` vehicle node'unda başlık satırının sağındaki blok `flex items-center gap-1` olur: `<ShareActions variant="icons" .../>` + mevcut "değiştir" butonu. `app/hesapla/page.tsx` vehicleHeader'ında (ready dalında) aynı düzen (slug'lar doluysa ikonlar). Her iki dosyada ValuationCard'a verilen `actions` prop'u ve sonuç-altı ShareActions KALDIRILIR; `ValuationCard`'dan `actions` prop'u silinir (`{result && actions}` satırı dahil).

- [ ] **Step 1: Kırmızı testler** — `components/ShareActionsIcons.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect, vi, afterEach } from "vitest";
import { ShareActions } from "@/components/ShareActions";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const props = {
  year: 2020, brandSlug: "alfa-romeo", modelSlug: "giulia-2-0",
  brandName: "ALFA ROMEO", modelName: "GIULIA 2.0",
  tramers: [{ date: "2024-01-01", amount: 50000 }],
};

it("icons variant renders icon-only buttons with Turkish aria-labels", () => {
  render(<ShareActions {...props} variant="icons" />);
  expect(screen.getByRole("button", { name: "Linki kopyala" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Görseli indir" })).toBeInTheDocument();
  // metin görünmez (ikon-only): buton içinde 'Linki kopyala' text node'u yok
  expect(screen.queryByText("Linki kopyala")).toBeNull();
});

it("copy still works and flips to check state", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  render(<ShareActions {...props} variant="icons" />);
  await userEvent.click(screen.getByRole("button", { name: "Linki kopyala" }));
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/hesapla/2020/alfa-romeo/giulia-2-0?t="));
  expect(await screen.findByRole("button", { name: "Kopyalandı" })).toBeInTheDocument();
});
```

`components/VehicleCalculator.test.tsx`'e: başlık bölgesinde ikonların varlığı (`getByRole("button", { name: "Linki kopyala" })`) + `queryByText("Linki kopyala")` null (metinli buton kalmadı) assertleri.

- [ ] **Step 2: Kırıldıklarını gör** → FAIL. Mevcut `ShareActions.test.tsx` + `PresetShareActions.test.tsx` hâlâ PASS olmalı (default buttons — kontrol koş).

- [ ] **Step 3: Implementasyon** — Base'de `variant` dallanması (buttons JSX'i AYNEN korunur; icons JSX'i Interfaces'te tarif edilen üç ikon buton; kopyalandı durumunda aria-label "Kopyalandı"):

```tsx
  if (variant === "icons") {
    return (
      <div className="flex items-center gap-0.5">
        <Button type="button" variant="ghost" size="icon"
          aria-label={copied ? "Kopyalandı" : "Linki kopyala"} title={copied ? "Kopyalandı" : "Linki kopyala"}
          onClick={copyLink}>
          {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
        </Button>
        <Button type="button" variant="ghost" size="icon"
          aria-label="Görseli indir"
          title={downloadError ? "Görsel alınamadı — lütfen tekrar deneyin" : "Görseli indir"}
          className={downloadError ? "text-destructive" : undefined}
          onClick={downloadImage}>
          <Download aria-hidden="true" />
        </Button>
        {canNative && (
          <Button type="button" variant="ghost" size="icon" aria-label="Paylaş" title="Paylaş" onClick={shareNative}>
            <Share2 aria-hidden="true" />
          </Button>
        )}
      </div>
    );
  }
  return ( /* mevcut buttons JSX aynen */ );
```

`VehicleCalculator` vehicle node sağ bloğu:

```tsx
              <div className="flex items-center gap-1">
                <ShareActions
                  variant="icons"
                  year={year} brandSlug={brand.slug} modelSlug={model.slug}
                  brandName={brand.name} modelName={model.name} tramers={tramers}
                />
                <Button asChild variant="outline" size="sm">
                  <Link href="/hesapla">değiştir</Link>
                </Button>
              </div>
```

(ValuationCard çağrısından `actions={...}` bloğu silinir.) `app/hesapla/page.tsx` vehicleHeader ready dalında aynı desen (`vehicle.brandSlug && vehicle.modelSlug` koşuluyla ikonlar + mevcut "değiştir" butonu); `actions` prop kullanımı silinir. `ValuationCard.tsx`: `actions` prop'u ve `{result && actions}` kaldırılır (Faz A'daki hâline döner + ResultCardBody kalır).

- [ ] **Step 4: Geçtiklerini gör** — `npm test` TÜMÜ (mevcut share testleri dahil). **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add components/ShareActions.tsx components/ShareActionsIcons.test.tsx components/ValuationCard.tsx components/VehicleCalculator.tsx components/VehicleCalculator.test.tsx app/hesapla/page.tsx
git commit -m "feat(share): ikon paylaşım butonları araç başlığının sağına — ValuationCard.actions kalktı"
```

---

### Task 6: Dev görsel doğrulama (screenshot'lar AÇILIR)

**Files:** (kod beklenmez; sorun → BLOCKED)

- [ ] **Step 1:**

```bash
cd /Users/suphero/Projects/suphero/tramerli/tramerli
PORT=3101 npm run dev &   # hazır olunca (lokal D1 dolu):
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --hide-scrollbars --run-all-compositor-stages-before-draw \
  --screenshot=/tmp/leaf-switch.png --window-size=1280,1600 --virtual-time-budget=15000 \
  "http://localhost:3101/hesapla/2020/alfa-romeo/giulia-2-0-200-sprint-rwd-at"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --hide-scrollbars --run-all-compositor-stages-before-draw \
  --screenshot=/tmp/brand-median.png --window-size=1280,1600 --virtual-time-budget=15000 \
  "http://localhost:3101/hesapla/2020/alfa-romeo"
lsof -ti :3101 | xargs kill
```

- [ ] **Step 2: İKİSİNİ DE Read ile AÇ ve tarif et:** leaf'te başlık sağında 2-3 ikon + "değiştir"; sonuç altında ESKİ butonların OLMADIĞI; segmented switch; marka sayfasında medyan eğri + not + özet satırında −₺/−%. Screenshot'ları `.superpowers/sdd/` altına da kopyala (kontrolör bakacak).

- [ ] **Step 3: Final kapı** — `npm run check` yeşil; commit gerekmiyorsa yok.
