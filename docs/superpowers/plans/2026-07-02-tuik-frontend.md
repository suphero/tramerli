# TÜİK İstatistik — Plan 2: Frontend — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/istatistikler/yeni-kayit` + `/istatistikler/ikinci-el-devir` sayfalarını yayınla ve `/bul`'u "Piyasa" çatısına dönüştür (header dahil) — veri prod D1 `vehicle_stats`'ta hazır.

**Architecture:** `lib/db.ts`'e üç okuma sorgusu + `lib/stats.ts`'e saf özetleyici + `lib/stats-pages.ts`'e sayfa konfigürasyonu; `cached()` 6s sarmalayıcılar `lib/catalog.ts`'te. `StatsChart` (recharts BarChart, ValueChart deseni). Tek dinamik rota `app/istatistikler/[slug]/page.tsx` konfig-haritalı; `/bul` hub'ına istatistik bölümü + header "Piyasa". Sitemap + lokal seed + preview doğrulaması.

**Tech Stack:** Next.js 16 App Router (params Promise), recharts, Vitest + RTL + better-sqlite3 D1 shim, `cached()` Workers Cache deseni.

**Spec:** `docs/superpowers/specs/2026-07-02-tuik-istatistik-sayfalari-design.md` (Plan 2 bölümü + tek-çatı revizyonu).

## Global Constraints

- Branch: `tuik-stats-frontend` (tramerli reposu, main'den).
- Sayfalar `force-dynamic`; D1 sorguları `cached()` 6s TTL (`CATALOG_TTL_SECONDS` deseni, lib/catalog.ts).
- URL'ler: `/istatistikler/yeni-kayit`, `/istatistikler/ikinci-el-devir` — ayrı istatistik hub'ı YOK; çatı `/bul` ("Piyasa"). Breadcrumb: Ana sayfa → Piyasa (`/bul`) → sayfa.
- Metadata: canonical + `openGraph: { siteName: SITE_NAME, locale: "tr_TR", type: "website", url, ... }` elle taşınır (Next merge bütün değiştirir — Faz A dersi); `Dataset` JSON-LD TÜİK atıflı.
- Kaynak damgası: `Kaynak: TÜİK, Motorlu Kara Taşıtları · {formatPeriod(sonDönem)}`.
- Boş veri (seri yok): sayfa 404 DEĞİL — "Veri hazırlanıyor" bloğu; hub'daki istatistik bölümü veri yoksa gizlenir.
- Guardrail: metinler bilgi/istatistik konumunda; değerleme aracına cevap-SONRASI çapraz link; "tramer sorgulama"/hukuki değer kaybı kümesine değinilmez.
- Sayılar `formatNumber` (yeni; `tr-TR`, örn. `159.623`), oranlar `formatSignedPercent`, dönem `formatPeriod` (`lib/format.ts`).
- Test şeması: yeni test dosyaları `d1/migrations/0001_init.sql` + `0003_vehicle_stats.sql`'i BİRLİKTE yükler (readFileSync + concat).
- Her task: ilgili testler + `npm run lint && npm run typecheck` → commit (footer `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`). TDD: kırmızıyı GÖR.

---

### Task 1: Sorgu katmanı + saf yardımcılar + sayfa konfigürasyonu (TDD)

**Files:**
- Modify: `lib/db.ts` (üç sorgu), `lib/format.ts` (`formatNumber`), `lib/catalog.ts` (cached sarmalayıcılar)
- Create: `lib/stats.ts`, `lib/stats.test.ts`, `lib/stats-pages.ts`, `lib/db-stats.test.ts`
- Modify: `lib/format.test.ts` (formatNumber testleri)

**Interfaces (sonraki task'ler bunlara bağlanır):**
- `lib/db.ts`:
  `vehicleStatsSeries(db, metric: string, vehicleType: string): Promise<{ period: number; value: number }[]>` (period ASC, tüm seri — ≤ ~260 satır);
  `vehicleStatsLatestPeriod(db, metric: string): Promise<number | null>`;
  `vehicleStatsBreakdown(db, metric: string, period: number): Promise<{ vehicleType: string; value: number }[]>` (value DESC).
- `lib/stats.ts`: `summarizeStats(series: { period: number; value: number }[]): { latest: { period: number; value: number } | null; mom: number | null; yoy: number | null }` — mom: sondan bir önceki dönem TAM BİR AY önceyse ve >0 ise oran-1, değilse null; yoy: `period-100` serideyse ve >0 ise oran-1.
- `lib/stats-pages.ts`:
  `type StatPage = { slug: string; metric: string; title: string; h1: string; description: string; intro: string }`;
  `STAT_PAGES: StatPage[]` (aşağıdaki iki kayıt AYNEN), `STAT_SLUGS: string[]`, `getStatPage(slug): StatPage | undefined`.
- `lib/catalog.ts`: `getStatsSeries(metric: string, vehicleType?: string /* default "toplam" */): Promise<{ period: number; value: number }[]>` ve `getStatsBreakdown(metric: string): Promise<{ vehicleType: string; value: number; period: number } | null ... >` — TAM imza: `getStatsBreakdown(metric: string): Promise<{ period: number; rows: { vehicleType: string; value: number }[] } | null>` (son dönem + o dönemin kırılımı; seri yoksa null). İkisi de `cached()` 6s.
- `lib/format.ts`: `formatNumber(value: number): string` — `tr-TR`, tam sayı (159623 → `"159.623"`).

- [ ] **Step 1: Kırmızı testler.**

`lib/format.test.ts`'e:

```ts
import { formatNumber } from "@/lib/format";

describe("formatNumber", () => {
  it("formats counts with tr-TR grouping", () => {
    expect(formatNumber(159623)).toBe("159.623");
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(1024)).toBe("1.024");
  });
});
```

`lib/stats.test.ts` (yeni):

```ts
import { describe, it, expect } from "vitest";
import { summarizeStats } from "@/lib/stats";

const s = (rows: [number, number][]) => rows.map(([period, value]) => ({ period, value }));

describe("summarizeStats", () => {
  it("returns latest with MoM and YoY when both anchors exist", () => {
    const out = summarizeStats(s([[202505, 210295], [202604, 182034], [202605, 159623]]));
    expect(out.latest).toEqual({ period: 202605, value: 159623 });
    expect(out.mom).toBeCloseTo(159623 / 182034 - 1, 10);
    expect(out.yoy).toBeCloseTo(159623 / 210295 - 1, 10);
  });
  it("mom is null when the previous month is missing (gap)", () => {
    const out = summarizeStats(s([[202603, 100], [202605, 120]]));
    expect(out.mom).toBeNull();
  });
  it("yoy handles the January wrap (202601 → 202501)", () => {
    const out = summarizeStats(s([[202501, 100], [202512, 110], [202601, 130]]));
    expect(out.mom).toBeCloseTo(130 / 110 - 1, 10);
    expect(out.yoy).toBeCloseTo(130 / 100 - 1, 10);
  });
  it("empty series → all null", () => {
    expect(summarizeStats([])).toEqual({ latest: null, mom: null, yoy: null });
  });
});
```

`lib/db-stats.test.ts` (yeni; mevcut lib/db.test.ts deseninde ama İKİ migration'ı yükler):

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";
import * as db from "@/lib/db";

const schema =
  readFileSync(path.resolve(__dirname, "../d1/migrations/0001_init.sql"), "utf8") +
  readFileSync(path.resolve(__dirname, "../d1/migrations/0003_vehicle_stats.sql"), "utf8");

function seed(s: ReturnType<typeof makeTestD1>["_sqlite"]) {
  s.exec(`
    INSERT INTO vehicle_stats (metric, vehicle_type, period, value) VALUES
      ('yeni_kayit','toplam',202604,182034),
      ('yeni_kayit','toplam',202605,159623),
      ('yeni_kayit','otomobil',202605,90000),
      ('yeni_kayit','motosiklet',202605,50000),
      ('devir','toplam',202605,752150);
  `);
}

let D1: ReturnType<typeof makeTestD1>;
beforeEach(() => { D1 = makeTestD1(schema, seed); });

describe("vehicle_stats sorguları", () => {
  it("vehicleStatsSeries: metric+type serisi period ASC", async () => {
    const rows = await db.vehicleStatsSeries(D1 as never, "yeni_kayit", "toplam");
    expect(rows).toEqual([{ period: 202604, value: 182034 }, { period: 202605, value: 159623 }]);
  });
  it("vehicleStatsLatestPeriod: metrik için son dönem; yoksa null", async () => {
    expect(await db.vehicleStatsLatestPeriod(D1 as never, "devir")).toBe(202605);
    expect(await db.vehicleStatsLatestPeriod(D1 as never, "yok")).toBeNull();
  });
  it("vehicleStatsBreakdown: dönemin tür kırılımı value DESC", async () => {
    const rows = await db.vehicleStatsBreakdown(D1 as never, "yeni_kayit", 202605);
    expect(rows).toEqual([
      { vehicleType: "toplam", value: 159623 },
      { vehicleType: "otomobil", value: 90000 },
      { vehicleType: "motosiklet", value: 50000 },
    ]);
  });
});
```

- [ ] **Step 2: Kırıldıklarını gör** — `npx vitest run lib/format.test.ts lib/stats.test.ts lib/db-stats.test.ts` → FAIL'ler (fonksiyonlar yok).

- [ ] **Step 3: Implementasyon.**

`lib/format.ts` sonuna:

```ts
const plainNumber = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });

/** Adet/sayı biçimi, örn. 159623 -> "159.623" (₺'siz — TÜİK istatistik sayıları). */
export function formatNumber(value: number): string {
  return plainNumber.format(value);
}
```

`lib/stats.ts` (yeni — saf, client+server ortak; server-only YOK):

```ts
// TÜİK istatistik serisi özetleyicisi: son dönem + MoM/YoY. Saf — sayfa ve hub kartları kullanır.
export type StatPoint = { period: number; value: number };
export type StatSummary = { latest: StatPoint | null; mom: number | null; yoy: number | null };

/** period YYYYMM'de bir ay geri gider (Ocak → önceki yıl Aralık). */
function prevMonth(period: number): number {
  return period % 100 === 1 ? period - 100 + 11 : period - 1;
}

export function summarizeStats(series: StatPoint[]): StatSummary {
  if (series.length === 0) return { latest: null, mom: null, yoy: null };
  const byPeriod = new Map(series.map((p) => [p.period, p.value]));
  const latest = series[series.length - 1];
  const momBase = byPeriod.get(prevMonth(latest.period));
  const yoyBase = byPeriod.get(latest.period - 100);
  return {
    latest,
    mom: momBase !== undefined && momBase > 0 ? latest.value / momBase - 1 : null,
    yoy: yoyBase !== undefined && yoyBase > 0 ? latest.value / yoyBase - 1 : null,
  };
}
```

`lib/stats-pages.ts` (yeni — statik konfig; kopyalar AYNEN):

```ts
// /istatistikler sayfa konfigürasyonu. Guardrail: bilgi/istatistik konumu;
// değerleme aracına yalnız cevap-sonrası çapraz link (sayfa şablonunda).
export type StatPage = {
  slug: string;
  metric: string;
  title: string;
  h1: string;
  description: string;
  intro: string;
};

export const STAT_PAGES: StatPage[] = [
  {
    slug: "yeni-kayit",
    metric: "yeni_kayit",
    title: "Aylık Trafiğe Yeni Kayıt İstatistikleri (TÜİK) | Tramerli",
    h1: "Türkiye'de aylık trafiğe yeni kayıt istatistikleri",
    description:
      "Türkiye'de her ay trafiğe ilk kez kaydolan araç sayıları — TÜİK Motorlu Kara Taşıtları verisiyle, taşıt türü kırılımıyla. Otomobil, motosiklet ve toplam yeni kayıt trendi.",
    intro:
      "Yeni kayıt, o ay trafiğe ilk kez çıkan taşıt sayısıdır. Rakamlar TÜİK'in Motorlu Kara Taşıtları bülteninden gelir; her ayın verisi bir sonraki ayın ortasında yayımlanır ve burada otomatik güncellenir.",
  },
  {
    slug: "ikinci-el-devir",
    metric: "devir",
    title: "Aylık İkinci El Araç Devir İstatistikleri (TÜİK) | Tramerli",
    h1: "Türkiye'de aylık ikinci el araç devir istatistikleri",
    description:
      "Türkiye'de her ay el değiştiren (devri yapılan) araç sayıları — TÜİK Motorlu Kara Taşıtları verisiyle, taşıt türü kırılımıyla. İkinci el araç pazarının aylık nabzı.",
    intro:
      "Devir, o ay noter üzerinden el değiştiren (devri yapılan) taşıt sayısıdır — ikinci el pazarının en doğrudan hacim göstergesi. Rakamlar TÜİK'in Motorlu Kara Taşıtları bülteninden gelir ve aylık güncellenir.",
  },
];

export const STAT_SLUGS: string[] = STAT_PAGES.map((p) => p.slug);

export function getStatPage(slug: string): StatPage | undefined {
  return STAT_PAGES.find((p) => p.slug === slug);
}
```

`lib/db.ts` sonuna:

```ts
export type VehicleStatPoint = { period: number; value: number };

export async function vehicleStatsSeries(
  db: D1Database, metric: string, vehicleType: string
): Promise<VehicleStatPoint[]> {
  const { results } = await db
    .prepare("SELECT period, value FROM vehicle_stats WHERE metric = ? AND vehicle_type = ? ORDER BY period ASC")
    .bind(metric, vehicleType).all<VehicleStatPoint>();
  return results;
}

export async function vehicleStatsLatestPeriod(db: D1Database, metric: string): Promise<number | null> {
  const p = await scalarInt(db, "SELECT COALESCE(MAX(period),0) AS v FROM vehicle_stats WHERE metric = ?", metric);
  return p > 0 ? p : null;
}

export async function vehicleStatsBreakdown(
  db: D1Database, metric: string, period: number
): Promise<{ vehicleType: string; value: number }[]> {
  const { results } = await db
    .prepare(`SELECT vehicle_type AS vehicleType, value FROM vehicle_stats
              WHERE metric = ? AND period = ? ORDER BY value DESC`)
    .bind(metric, period).all<{ vehicleType: string; value: number }>();
  return results;
}
```

`lib/catalog.ts` sonuna (cached sarmalayıcılar — dosyadaki mevcut desenle):

```ts
export type StatPoint = { period: number; value: number };
export type StatBreakdown = { period: number; rows: { vehicleType: string; value: number }[] };

export const getStatsSeries = cache(async (metric: string, vehicleType: string = "toplam"): Promise<StatPoint[]> => {
  return cached(`stats-series-${metric}-${vehicleType}`, CATALOG_TTL_SECONDS, () =>
    svcDb.vehicleStatsSeries(getDb(), metric, vehicleType)
  );
});

export const getStatsBreakdown = cache(async (metric: string): Promise<StatBreakdown | null> => {
  return cached(`stats-breakdown-${metric}`, CATALOG_TTL_SECONDS, async () => {
    const period = await svcDb.vehicleStatsLatestPeriod(getDb(), metric);
    if (period === null) return null;
    return { period, rows: await svcDb.vehicleStatsBreakdown(getDb(), metric, period) };
  });
});
```

(NOT: `lib/catalog.ts` şu an `db`yi `lib/catalog-service` üzerinden kullanıyor ve doğrudan `lib/db` importu yok — dosyaya `import * as svcDb from "@/lib/db";` ekleyin. `cache` zaten import'lu.)

- [ ] **Step 4: Geçtiklerini gör** — aynı üç test dosyası → PASS.

- [ ] **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add lib/db.ts lib/db-stats.test.ts lib/stats.ts lib/stats.test.ts lib/stats-pages.ts lib/format.ts lib/format.test.ts lib/catalog.ts
git commit -m "feat(stats): vehicle_stats sorguları + özetleyici + sayfa konfigürasyonu"
```

---

### Task 2: `StatsChart` bileşeni (TDD)

**Files:**
- Create: `components/StatsChart.tsx`, `components/StatsChart.test.tsx`

**Interfaces:**
- Consumes: `formatNumber`, `formatPeriod` (`@/lib/format`).
- Produces: `StatsChart({ series, label }: { series: { period: number; value: number }[]; label: string })` — recharts `BarChart` (aylık ADET verisi; çizgi değil sütun), son 36 nokta `slice(-36)`, `series.length < 2` → null.

- [ ] **Step 1: Kırmızı test** — `components/StatsChart.test.tsx` (ValueChart.test kalıbı — recharts jsdom'da SVG üretir; varlık + erişilebilirlik assert'leri):

```tsx
import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { StatsChart } from "@/components/StatsChart";

const series = Array.from({ length: 40 }, (_, i) => ({
  period: 202301 + Math.floor(i / 12) * 100 + (i % 12),
  value: 100000 + i * 1000,
}));

it("renders an accessible section for the series", () => {
  render(<StatsChart series={series} label="Aylık yeni kayıt" />);
  expect(screen.getByRole("region", { name: /aylık yeni kayıt/i })).toBeInTheDocument();
});

it("returns nothing for a series shorter than 2 points", () => {
  const { container } = render(<StatsChart series={[{ period: 202605, value: 1 }]} label="x" />);
  expect(container).toBeEmptyDOMElement();
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run components/StatsChart.test.tsx` → FAIL.

- [ ] **Step 3: Implementasyon** — `components/StatsChart.tsx`:

```tsx
"use client";

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { formatNumber, formatPeriod } from "@/lib/format";

type Point = { period: number; value: number };

const MAX_POINTS = 36;

type ChartTooltipProps = {
  active?: boolean;
  payload?: Array<{ value?: unknown }>;
  label?: unknown;
};

function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{formatPeriod(Number(label))}</div>
      <div className="tabular-nums">{formatNumber(Number(payload[0].value))}</div>
    </div>
  );
}

/** Aylık adet serisi (son 36 ay) — sütun grafik. ValueChart'ın istatistik kardeşi. */
export function StatsChart({ series, label }: { series: Point[]; label: string }) {
  if (!series || series.length < 2) return null;
  const rows = series.slice(-MAX_POINTS);
  return (
    <section aria-label={label} className="mt-5">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="period"
              tickFormatter={(p: number) => formatPeriod(p)}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(v: number) => formatNumber(v)}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              width={64}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--muted)" }} />
            <Bar dataKey="value" name={label} fill="var(--primary)" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Geçtiğini gör** → PASS. **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add components/StatsChart.tsx components/StatsChart.test.tsx
git commit -m "feat(stats): StatsChart — aylık adet sütun grafiği (son 36 ay)"
```

---

### Task 3: `/istatistikler/[slug]` sayfası (TDD)

**Files:**
- Create: `app/istatistikler/[slug]/page.tsx`, `app/istatistikler/[slug]/page.test.tsx`

**Interfaces:**
- Consumes: `getStatPage`/`STAT_PAGES` (Task 1), `getStatsSeries`/`getStatsBreakdown` (Task 1), `summarizeStats` (Task 1), `StatsChart` (Task 2), `formatNumber`/`formatSignedPercent`/`formatPeriod`, `SITE_URL`/`SITE_NAME`, `Breadcrumbs`, `JsonLd`.
- Produces: iki canlı sayfa; bilinmeyen slug → `notFound()`.

- [ ] **Step 1: Kırmızı testler** — `app/istatistikler/[slug]/page.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getStatsSeries: vi.fn().mockResolvedValue([
    { period: 202505, value: 210295 },
    { period: 202604, value: 182034 },
    { period: 202605, value: 159623 },
  ]),
  getStatsBreakdown: vi.fn().mockResolvedValue({
    period: 202605,
    rows: [
      { vehicleType: "toplam", value: 159623 },
      { vehicleType: "otomobil", value: 90000 },
    ],
  }),
}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }),
}));

import Page, { generateMetadata } from "./page";
import { getStatsSeries } from "@/lib/catalog";

describe("istatistik sayfası", () => {
  it("renders h1, latest value, changes, source stamp and cross-link", async () => {
    const ui = await Page({ params: Promise.resolve({ slug: "yeni-kayit" }) });
    render(ui);
    expect(screen.getByRole("heading", { level: 1, name: /trafiğe yeni kayıt/i })).toBeInTheDocument();
    expect(screen.getByText("159.623")).toBeInTheDocument();
    expect(screen.getAllByText(/önceki aya göre/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Kaynak: TÜİK, Motorlu Kara Taşıtları · Mayıs 2026/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /aracınız kaç para eder/i })).toHaveAttribute("href", "/hesapla");
  });

  it("unknown slug → notFound", async () => {
    await expect(Page({ params: Promise.resolve({ slug: "yok" }) })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("empty series → 'Veri hazırlanıyor' state (no crash)", async () => {
    vi.mocked(getStatsSeries).mockResolvedValueOnce([]);
    const ui = await Page({ params: Promise.resolve({ slug: "ikinci-el-devir" }) });
    render(ui);
    expect(screen.getByText(/veri hazırlanıyor/i)).toBeInTheDocument();
  });

  it("generateMetadata: canonical + og alanları + Dataset başlığı", async () => {
    const md = await generateMetadata({ params: Promise.resolve({ slug: "ikinci-el-devir" }) });
    expect(md.alternates?.canonical).toBe("/istatistikler/ikinci-el-devir");
    expect(md.openGraph?.siteName).toBe("Tramerli");
    expect(md.openGraph?.locale).toBe("tr_TR");
    expect(md.title).toMatch(/İkinci El Araç Devir/);
  });
});
```

- [ ] **Step 2: Kırıldığını gör** → FAIL (dosya yok).

- [ ] **Step 3: Implementasyon** — `app/istatistikler/[slug]/page.tsx`:

```tsx
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getStatPage } from "@/lib/stats-pages";
import { getStatsSeries, getStatsBreakdown } from "@/lib/catalog";
import { summarizeStats } from "@/lib/stats";
import { StatsChart } from "@/components/StatsChart";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { formatNumber, formatSignedPercent, formatPeriod } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";

// Veri canlı D1'den okunur (aylık TÜİK güncellemesi cron'la düşer).
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

const TYPE_LABELS: Record<string, string> = {
  toplam: "Toplam", otomobil: "Otomobil", motosiklet: "Motosiklet", kamyonet: "Kamyonet",
  kamyon: "Kamyon", minibus: "Minibüs", otobus: "Otobüs", ozel_amacli: "Özel amaçlı", traktor: "Traktör",
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const page = getStatPage(slug);
  if (!page) return {};
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: `/istatistikler/${slug}` },
    // Next merge openGraph'ı bütün değiştirir — kalıtım alanları elle taşınır.
    openGraph: {
      siteName: SITE_NAME,
      locale: "tr_TR",
      type: "website",
      url: `/istatistikler/${slug}`,
    },
  };
}

export default async function Page({ params }: { params: Params }) {
  const { slug } = await params;
  const page = getStatPage(slug);
  if (!page) notFound();

  const [series, breakdown] = await Promise.all([
    getStatsSeries(page.metric),
    getStatsBreakdown(page.metric),
  ]);
  const { latest, mom, yoy } = summarizeStats(series);

  const datasetJsonLd = latest && {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: page.h1,
    description: page.description,
    url: `${SITE_URL}/istatistikler/${slug}`,
    creator: { "@type": "Organization", name: "Türkiye İstatistik Kurumu (TÜİK)" },
    publisher: { "@type": "Organization", name: SITE_NAME },
    temporalCoverage: `${String(series[0].period).slice(0, 4)}-${String(series[0].period).slice(4)}/${String(latest.period).slice(0, 4)}-${String(latest.period).slice(4)}`,
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      {datasetJsonLd && <JsonLd data={datasetJsonLd} />}
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Piyasa", href: "/bul" },
          { name: page.h1, href: `/istatistikler/${slug}` },
        ]}
      />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{page.h1}</h1>
        <p className="text-[15px] leading-relaxed text-muted-foreground">{page.intro}</p>
      </header>

      {latest ? (
        <>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {formatPeriod(latest.period)}
            </p>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
              {formatNumber(latest.value)}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {mom !== null && (
                <span className={mom < 0 ? "text-destructive" : "text-[#1F7A54]"}>
                  önceki aya göre {formatSignedPercent(mom)}
                </span>
              )}
              {yoy !== null && (
                <span className={yoy < 0 ? "text-destructive" : "text-[#1F7A54]"}>
                  geçen yılın aynı ayına göre {formatSignedPercent(yoy)}
                </span>
              )}
            </div>
          </div>

          <StatsChart series={series} label={page.h1} />

          {breakdown && breakdown.rows.length > 0 && (
            <section aria-label="Taşıt türü kırılımı" className="space-y-2">
              <h2 className="text-sm font-semibold text-foreground">
                {formatPeriod(breakdown.period)} — taşıt türüne göre
              </h2>
              <table className="w-full text-sm">
                <caption className="sr-only">Taşıt türü kırılımı</caption>
                <tbody>
                  {breakdown.rows.map((r) => (
                    <tr key={r.vehicleType} className="border-b border-border/60">
                      <td className="py-1.5 text-muted-foreground">{TYPE_LABELS[r.vehicleType] ?? r.vehicleType}</td>
                      <td className="py-1.5 text-right tabular-nums">{formatNumber(r.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <p className="text-xs text-muted-foreground">
            Kaynak: TÜİK, Motorlu Kara Taşıtları · {formatPeriod(latest.period)}
          </p>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Veri hazırlanıyor — TÜİK serisi kısa süre içinde burada olacak.
        </div>
      )}

      <section className="space-y-1 border-t border-border pt-5 text-sm">
        <p className="text-muted-foreground">
          Bu sayfa piyasa hacmini gösterir; belirli bir aracın değerini merak ediyorsanız:
        </p>
        <p>
          <Link href="/hesapla" className="font-semibold text-gold-deep hover:underline">
            Aracınız kaç para eder? →
          </Link>
        </p>
      </section>
    </main>
  );
}
```

- [ ] **Step 4: Geçtiğini gör** → PASS. **Step 5: Dev'de bak** (lokal D1'de veri yoksa "Veri hazırlanıyor" görünür — Task 5'te seed var; şimdilik sayfanın 200 döndüğünü doğrula):

```bash
PORT=3101 npm run dev &   # hazır olunca:
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3101/istatistikler/yeni-kayit"   # 200
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3101/istatistikler/yok"          # 404
lsof -ti :3101 | xargs kill
```

- [ ] **Step 6: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add app/istatistikler/
git commit -m "feat(stats): /istatistikler/[slug] — TÜİK metrik sayfaları (Dataset JSON-LD, boş-veri durumu)"
```

---

### Task 4: `/bul` "Piyasa" çatısı + SiteHeader (TDD)

**Files:**
- Modify: `app/bul/page.tsx`, `components/SiteHeader.tsx`
- Create: `app/bul/page.hub.test.tsx`
- Modify: `components/SiteHeader.test.tsx` (link metni assert'i güncellenir)

**Interfaces:**
- Consumes: `STAT_PAGES` (Task 1), `getStatsSeries` (Task 1), `summarizeStats` (Task 1), `formatNumber`/`formatSignedPercent`/`formatPeriod`.
- Produces: `/bul` iki bölümlü çatı; header linki "Piyasa".

- [ ] **Step 1: Kırmızı testler.** `app/bul/page.hub.test.tsx` (yeni):

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getStatsSeries: vi.fn().mockResolvedValue([
    { period: 202604, value: 182034 },
    { period: 202605, value: 159623 },
  ]),
}));

import Page from "./page";
import { getStatsSeries } from "@/lib/catalog";

describe("bul çatı hub'ı", () => {
  it("renders both sections: Araç Bulucu listeleri + Türkiye oto istatistikleri", async () => {
    const ui = await Page();
    render(ui);
    expect(screen.getByRole("heading", { level: 1, name: /araç piyasası/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /araç bulucu listeleri/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /türkiye oto istatistikleri/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /yeni kayıt/i })).toHaveAttribute("href", "/istatistikler/yeni-kayit");
    expect(screen.getByRole("link", { name: /ikinci el.*devir/i })).toHaveAttribute("href", "/istatistikler/ikinci-el-devir");
    expect(screen.getAllByText("159.623").length).toBeGreaterThan(0);
  });

  it("stats section hidden when there is no data", async () => {
    vi.mocked(getStatsSeries).mockResolvedValue([]);
    const ui = await Page();
    render(ui);
    expect(screen.queryByRole("heading", { name: /türkiye oto istatistikleri/i })).toBeNull();
  });
});
```

`components/SiteHeader.test.tsx`: "Araç Bulucu" link assert'ini bul (name regex'i) → `Piyasa` olarak güncelle (href `/bul` aynı kalır).

- [ ] **Step 2: Kırıldıklarını gör** → FAIL'ler.

- [ ] **Step 3: Implementasyon.**
  `components/SiteHeader.tsx`: `/bul` linkinin metni `Araç Bulucu` → `Piyasa`.
  `app/bul/page.tsx` — sayfa `async` olur, iki bölüm; mevcut preset listesi AYNEN korunur (yalnız bölüm başlığı eklenir):

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { FINDER_PRESETS } from "@/lib/presets";
import { STAT_PAGES } from "@/lib/stats-pages";
import { getStatsSeries } from "@/lib/catalog";
import { summarizeStats, type StatSummary } from "@/lib/stats";
import { formatNumber, formatSignedPercent, formatPeriod } from "@/lib/format";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_NAME } from "@/lib/site";

// İstatistik kartları D1'den okunur (cached 6s) — sayfa canlı render edilir.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Piyasa — Araç Listeleri ve Türkiye Oto İstatistikleri | ${SITE_NAME}`,
  description:
    "Araç piyasası tek çatıda: TSB değer verisiyle araç listeleri (değerini koruyan, en değerli…) ve TÜİK ile aylık yeni kayıt / ikinci el devir istatistikleri.",
  alternates: { canonical: "/bul" },
};

export default async function Page() {
  // Her metrik için son durum (veri yoksa bölüm gizlenir).
  const stats: { slug: string; h1: string; summary: StatSummary }[] = [];
  for (const p of STAT_PAGES) {
    const series = await getStatsSeries(p.metric).catch(() => []);
    const summary = summarizeStats(series);
    if (summary.latest) stats.push({ slug: p.slug, h1: p.h1, summary });
  }

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Piyasa", href: "/bul" },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Araç piyasası: listeler ve istatistikler
        </h1>
        <p className="text-sm text-muted-foreground">
          TSB değer verisiyle araç listeleri; TÜİK verisiyle aylık piyasa hacmi.
        </p>
      </header>

      <section aria-label="Araç Bulucu listeleri" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Araç Bulucu listeleri</h2>
        <ol className="overflow-hidden rounded-xl border border-border bg-card">
          {FINDER_PRESETS.map((p, i) => (
            <li key={p.slug}>
              <Link
                href={`/bul/${p.slug}`}
                className="flex items-center gap-3.5 border-b border-border p-4 transition-colors last:border-b-0 hover:bg-muted"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-secondary text-sm font-bold text-primary">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">{p.menuTitle}</span>
                    <span
                      className={
                        "rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase " +
                        (p.axis === "reel"
                          ? "bg-[#E6F1EB] text-[#1F7A54]"
                          : "bg-accent text-accent-foreground")
                      }
                    >
                      {p.axis}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{p.menuDesc}</span>
                </span>
                <span aria-hidden="true" className="text-xl text-muted-foreground">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="px-1 text-xs text-muted-foreground">
          Listeler aylık TSB güncellemesiyle tazelenir; sıralamadır, satılık ilan değildir.
        </p>
      </section>

      {stats.length > 0 && (
        <section aria-label="Türkiye oto istatistikleri" className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">Türkiye oto istatistikleri</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {stats.map(({ slug, h1, summary }) => (
              <Link
                key={slug}
                href={`/istatistikler/${slug}`}
                className="rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {slug === "yeni-kayit" ? "Yeni kayıt" : "İkinci el devir"} · {formatPeriod(summary.latest!.period)}
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
                  {formatNumber(summary.latest!.value)}
                </p>
                {summary.mom !== null && (
                  <p className={"mt-0.5 text-sm " + (summary.mom < 0 ? "text-destructive" : "text-[#1F7A54]")}>
                    önceki aya göre {formatSignedPercent(summary.mom)}
                  </p>
                )}
              </Link>
            ))}
          </div>
          <p className="px-1 text-xs text-muted-foreground">Kaynak: TÜİK, Motorlu Kara Taşıtları.</p>
        </section>
      )}
    </main>
  );
}
```

- [ ] **Step 4: Geçtiklerini gör** — `npx vitest run app/bul/page.hub.test.tsx components/SiteHeader.test.tsx` → PASS; tüm suite'te `/bul` slug testleri de geçmeli (o sayfaya dokunulmadı).

- [ ] **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add app/bul/page.tsx app/bul/page.hub.test.tsx components/SiteHeader.tsx components/SiteHeader.test.tsx
git commit -m "feat(stats): /bul 'Piyasa' çatısı — listeler + istatistik kartları; header linki Piyasa"
```

---

### Task 5: Sitemap + lokal seed + preview e2e + ROADMAP

**Files:**

- Modify: `app/sitemap-pages.xml/route.ts`, `app/sitemap-pages.xml/route.test.ts`, `ROADMAP.md`

- [ ] **Step 1: Kırmızı test** — `route.test.ts`'e: çıktının `/istatistikler/yeni-kayit` ve `/istatistikler/ikinci-el-devir` loc'larını içerdiği assert'i (dosyanın mevcut assert kalıbıyla).

- [ ] **Step 2: Implementasyon** — `route.ts`: `import { STAT_SLUGS } from "@/lib/stats-pages";` + pages dizisine:

```ts
    ...STAT_SLUGS.map((slug) => ({
      loc: `${SITE_URL}/istatistikler/${slug}`,
      priority: "0.7",
    })),
```

- [ ] **Step 3: Lokal seed (dev'de gerçek veri görmek için):**

```bash
cd /Users/suphero/Projects/suphero/tramerli/tramerli
npx wrangler d1 export tramerli --remote --output /tmp/vehicle_stats.sql --table vehicle_stats --no-schema
npx wrangler d1 execute tramerli --local --file /tmp/vehicle_stats.sql
npx wrangler d1 execute tramerli --local --command "SELECT COUNT(*) AS n FROM vehicle_stats"   # ~6399
```

(`--no-schema` çalışmazsa: export'u şemalı al, dosyadan `CREATE TABLE` satırlarını `sed -i '' '/^CREATE TABLE/,/^);/d'` ile silip execute et.)

- [ ] **Step 4: Dev'de gerçek veriyle GÖZLE** (headless Chrome, screenshot'ları AÇ ve BAK):

```bash
PORT=3101 npm run dev &
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --hide-scrollbars \
  --screenshot=/tmp/stats-yeni-kayit.png --window-size=1280,1400 --virtual-time-budget=12000 \
  "http://localhost:3101/istatistikler/yeni-kayit"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --hide-scrollbars \
  --screenshot=/tmp/bul-piyasa.png --window-size=1280,1200 --virtual-time-budget=12000 \
  "http://localhost:3101/bul"
# BAK: büyük sayı 159.623 + MoM/YoY renkleri, 36 aylık sütun grafik, kırılım tablosu, TÜİK damgası;
# /bul'da iki bölüm + istatistik kartları; header'da "Piyasa".
curl -s "http://localhost:3101/istatistikler/ikinci-el-devir" | grep -o '"@type":"Dataset"'
lsof -ti :3101 | xargs kill
```

- [ ] **Step 5: Preview (gerçek Worker) hızlı doğrulama:**

```bash
npm run build && npx opennextjs-cloudflare preview &
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8787/istatistikler/yeni-kayit"    # 200 (prod D1'de veri VAR)
curl -s "http://localhost:8787/bul" | grep -c "Türkiye oto istatistikleri"                    # >=1
lsof -ti :8787 | xargs kill
```

- [ ] **Step 6: ROADMAP** — 🟡 "TÜİK / ODMD istatistik sayfaları" maddesini "✅ Son tamamlananlar"a taşı (kompakt bullet: TÜİK SDMX ingest + /istatistikler sayfaları + Piyasa çatısı; ODMD ertelendi-koşullu notu 🟠 listede kalabilir ya da maddeye sıkıştırılır).

- [ ] **Step 7: Final kapı + commit**

```bash
npm run check
git add app/sitemap-pages.xml/ ROADMAP.md
git commit -m "feat(stats): sitemap + ROADMAP — TÜİK istatistik sayfaları yayında"
```
