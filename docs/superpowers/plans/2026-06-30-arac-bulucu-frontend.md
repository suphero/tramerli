# Araç Bulucu — Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the "Araç Bulucu" surface — a `/bul` menu hub and four crawlable `/bul/[slug]` preset list pages — consuming the backend `GET /catalog/search`, with `ItemList` schema, sitemap entries, and inbound internal links.

**Architecture:** A single `lib/presets.ts` registry defines the 4 presets (sort + copy); `lib/catalog.ts` gains a `searchVehicles` client. `/bul` is a static menu list page (sync component). `/bul/[slug]` is a `force-dynamic` server component that fetches live, renders a dense `FinderResultList` table (reel/nominal change for reel presets), emits `ItemList` JSON-LD, and links each row to its `/hesapla/...` page. Distribution: sitemap entries + a header nav link + a cross-link from model pages.

**Tech Stack:** Next.js (App Router — see `AGENTS.md`: follow EXISTING repo patterns, not training-data assumptions), React 19 server components, Tailwind v4 tokens, Vitest + Testing Library.

## Global Constraints

- Frontend dir: `tramerli-frontend/`. Run tests: `cd tramerli-frontend && npx vitest run`.
- **AGENTS.md:** "This is NOT the Next.js you know." Mirror existing files exactly: dynamic pages use `type Params = Promise<{...}>` + `await params`; `notFound()` from `next/navigation`; `export const dynamic = "force-dynamic"`; `generateMetadata` returns `{}` for unknown.
- Data pages are `force-dynamic` (Cloudflare read-only static cache can't store ISR) — same as `app/hesapla/[year]/[brand]/[model]/page.tsx`.
- Slugs come from the backend (`brand.slug`, `model.slug`); the frontend never slugifies.
- Identity tokens: ink `#0F2138`, navy `--primary #102A47`, amber `--gold #C2912F`, IBM Plex Sans, radius 12px. Reuse Tailwind token classes (`text-foreground`, `bg-card`, `border-border`, `text-muted-foreground`, `text-primary`, `text-gold-deep`).
- Reuse helpers: `formatCurrency`, `formatPercent` (`lib/format.ts`); `JsonLd`, `Breadcrumbs`; `SITE_URL`, `SITE_NAME` (`lib/site.ts`).
- Backend `GET /catalog/search` JSON row: `{ year, brand:{code,name,slug}, model:{code,name,slug}, current_price, nominal_change, real_change, start_price, end_period, start_period }`. `*_change` are ratios (e.g. `0.096` = +9.6%); `end_period`/`start_period` are `YYYYMM`.
- Backend plan (`2026-06-30-arac-bulucu-backend.md`) must be built/merged first; this plan consumes its endpoint.
- Spec: `docs/superpowers/specs/2026-06-30-arac-bulucu-design.md`; visual: `docs/superpowers/specs/2026-06-30-arac-bulucu-mockup.html`.

---

### Task 1: Preset registry + `searchVehicles` client

**Files:**
- Create: `tramerli-frontend/lib/presets.ts`
- Modify: `tramerli-frontend/lib/catalog.ts` (add `FinderRow` type + `searchVehicles`)
- Test: `tramerli-frontend/lib/presets.test.ts`

**Interfaces:**
- Produces:
```ts
// lib/presets.ts
export type FinderAxis = "reel" | "fiyat";
export type FinderSort = "retention_desc" | "retention_asc" | "price_desc" | "price_asc";
export type FinderPreset = {
  slug: string; axis: FinderAxis; sort: FinderSort;
  title: string; h1: string; description: string;
  menuTitle: string; menuDesc: string; intro: string;
};
export const FINDER_PRESETS: FinderPreset[];
export const PRESET_SLUGS: string[];
export function getPreset(slug: string): FinderPreset | undefined;

// lib/catalog.ts
export type FinderRow = {
  year: number; brand: CatalogItem; model: CatalogItem;
  current_price: number; nominal_change: number; real_change: number;
  start_price: number; end_period: number; start_period: number;
};
export function searchVehicles(params: Record<string, string | number>): Promise<FinderRow[]>;
```

- [ ] **Step 1: Write the failing test**

`tramerli-frontend/lib/presets.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { FINDER_PRESETS, PRESET_SLUGS, getPreset } from "@/lib/presets";

describe("finder presets", () => {
  it("has 4 presets with unique slugs and valid sorts", () => {
    expect(FINDER_PRESETS).toHaveLength(4);
    expect(new Set(PRESET_SLUGS).size).toBe(4);
    const sorts = new Set(["retention_desc", "retention_asc", "price_desc", "price_asc"]);
    for (const p of FINDER_PRESETS) expect(sorts.has(p.sort)).toBe(true);
  });
  it("resolves a known slug and rejects unknown", () => {
    expect(getPreset("reel-degerini-koruyan-araclar")?.sort).toBe("retention_desc");
    expect(getPreset("nope")).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd tramerli-frontend && npx vitest run lib/presets.test.ts`
Expected: FAIL — cannot resolve `@/lib/presets`.

- [ ] **Step 3: Create the registry**

`tramerli-frontend/lib/presets.ts`:
```ts
export type FinderAxis = "reel" | "fiyat";
export type FinderSort = "retention_desc" | "retention_asc" | "price_desc" | "price_asc";

export type FinderPreset = {
  slug: string;
  axis: FinderAxis;
  sort: FinderSort;
  title: string; // <title>
  h1: string;
  description: string; // meta description
  menuTitle: string; // hub menu label
  menuDesc: string; // hub menu one-liner
  intro: string; // detail page intro paragraph
};

export const FINDER_PRESETS: FinderPreset[] = [
  {
    slug: "reel-degerini-koruyan-araclar",
    axis: "reel",
    sort: "retention_desc",
    title: "Reel Değerini En İyi Koruyan Araçlar | Tramerli",
    h1: "Reel değerini en iyi koruyan araçlar",
    description:
      "Enflasyona (genel TÜFE) göre düzeltilmiş TSB kasko değerine göre son 12 ayda en az değer kaybeden araçlar. Ücretsiz, resmî veriyle.",
    menuTitle: "Reel değerini koruyan araçlar",
    menuDesc: "Enflasyona (TÜFE) göre en az değer kaybeden modeller.",
    intro:
      "Son 12 ayda nominal fiyatı artmış olsa bile çoğu araç enflasyon karşısında alım gücü kaybeder. Aşağıdaki modeller, reel (enflasyon-düzeltmeli) değerini en iyi koruyanlar.",
  },
  {
    slug: "reel-deger-kaybeden-araclar",
    axis: "reel",
    sort: "retention_asc",
    title: "Reel Değer Kaybeden Araçlar | Tramerli",
    h1: "Reel değer kaybeden araçlar",
    description:
      "Enflasyona göre alım gücü olarak en çok gerileyen araçlar; TSB kasko değeri + genel TÜFE ile hesaplanır.",
    menuTitle: "Reel değer kaybeden araçlar",
    menuDesc: "Alım gücü olarak en çok gerileyen modeller.",
    intro:
      "Aşağıdaki modeller son 12 ayda reel (enflasyon-düzeltmeli) olarak en çok değer kaybedenler — nominal fiyatları artmış olsa bile alım gücü olarak gerilediler.",
  },
  {
    slug: "en-yuksek-degerli-araclar",
    axis: "fiyat",
    sort: "price_desc",
    title: "En Yüksek Değerli Araçlar (Güncel TSB Kasko Değeri) | Tramerli",
    h1: "En yüksek değerli araçlar",
    description:
      "Güncel TSB kasko referans değeri en yüksek araçlar. Ücretsiz, resmî veriyle güncel liste.",
    menuTitle: "En yüksek değerli araçlar",
    menuDesc: "Güncel TSB kasko değeri en yüksek modeller.",
    intro:
      "Güncel TSB kasko referans değeri en yüksek araçlar. Değerler kasko referansıdır; piyasa satış fiyatı farklı olabilir.",
  },
  {
    slug: "en-dusuk-degerli-araclar",
    axis: "fiyat",
    sort: "price_asc",
    title: "En Düşük Değerli Araçlar (Güncel TSB Kasko Değeri) | Tramerli",
    h1: "En düşük değerli araçlar",
    description:
      "Güncel TSB kasko referans değeri en düşük araçlar. Ücretsiz, resmî veriyle güncel liste.",
    menuTitle: "En düşük değerli araçlar",
    menuDesc: "Güncel TSB kasko değeri en düşük modeller.",
    intro:
      "Güncel TSB kasko referans değeri en düşük araçlar. Değerler kasko referansıdır; piyasa satış fiyatı farklı olabilir.",
  },
];

export const PRESET_SLUGS: string[] = FINDER_PRESETS.map((p) => p.slug);

export function getPreset(slug: string): FinderPreset | undefined {
  return FINDER_PRESETS.find((p) => p.slug === slug);
}
```

- [ ] **Step 4: Add the `searchVehicles` client to `lib/catalog.ts`**

Append to `tramerli-frontend/lib/catalog.ts` (it already has the private `get<T>` helper and `CatalogItem`):
```ts
export type FinderRow = {
  year: number;
  brand: CatalogItem;
  model: CatalogItem;
  current_price: number;
  nominal_change: number;
  real_change: number;
  start_price: number;
  end_period: number;
  start_period: number;
};

// Always live (no ISR): same read-only-cache constraint as the rest of catalog.
export async function searchVehicles(
  params: Record<string, string | number>,
): Promise<FinderRow[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  }
  return (await get<FinderRow[]>(`/catalog/search?${qs.toString()}`)) ?? [];
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd tramerli-frontend && npx vitest run lib/presets.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd tramerli-frontend
git add lib/presets.ts lib/presets.test.ts lib/catalog.ts
git commit -m "feat(bul): finder preset registry + searchVehicles client

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Format helpers + `FinderResultList` component

**Files:**
- Modify: `tramerli-frontend/lib/format.ts` (add `formatSignedPercent`, `formatPeriod`)
- Modify: `tramerli-frontend/lib/format.test.ts` (add cases)
- Create: `tramerli-frontend/components/FinderResultList.tsx`
- Test: `tramerli-frontend/components/FinderResultList.test.tsx`

**Interfaces:**
- Consumes: `FinderRow` (Task 1), `formatCurrency`/`formatPercent` (existing).
- Produces:
```ts
export function formatSignedPercent(ratio: number): string; // 0.096 -> "+%9,6"; -0.007 -> "−%0,7"
export function formatPeriod(period: number): string;       // 202505 -> "Mayıs 2025"
export function FinderResultList(props: { rows: FinderRow[]; axis: "reel" | "fiyat" }): JSX.Element;
```

- [ ] **Step 1: Write the failing format test**

Add to `tramerli-frontend/lib/format.test.ts`:
```ts
import { formatSignedPercent, formatPeriod } from "@/lib/format";

describe("formatSignedPercent", () => {
  it("prefixes sign and formats magnitude", () => {
    expect(formatSignedPercent(0.096)).toBe("+%9,6");
    expect(formatSignedPercent(-0.007)).toBe("−%0,7");
  });
});

describe("formatPeriod", () => {
  it("renders a YYYYMM as Turkish month-year", () => {
    expect(formatPeriod(202505)).toBe("Mayıs 2025");
  });
});
```
(If `lib/format.test.ts` lacks the `describe`/`expect`/`it` import, add `import { describe, it, expect } from "vitest";` at the top.)

- [ ] **Step 2: Run test to verify it fails**

Run: `cd tramerli-frontend && npx vitest run lib/format.test.ts`
Expected: FAIL — `formatSignedPercent`/`formatPeriod` not exported.

- [ ] **Step 3: Add the helpers to `lib/format.ts`**

Append to `tramerli-frontend/lib/format.ts`:
```ts
/** Formats a ratio with an explicit sign, e.g. 0.096 -> "+%9,6", -0.007 -> "−%0,7". */
export function formatSignedPercent(ratio: number): string {
  const sign = ratio < 0 ? "−" : "+"; // U+2212 minus to match the design
  return sign + percent.format(Math.abs(ratio));
}

/** Formats a YYYYMM period int as Turkish month-year, e.g. 202505 -> "Mayıs 2025". */
export function formatPeriod(period: number): string {
  const y = Math.floor(period / 100);
  const m = period % 100;
  return monthYear.format(new Date(y, m - 1, 1));
}
```

- [ ] **Step 4: Run format test to verify it passes**

Run: `cd tramerli-frontend && npx vitest run lib/format.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the failing component test**

`tramerli-frontend/components/FinderResultList.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { FinderResultList } from "@/components/FinderResultList";
import type { FinderRow } from "@/lib/catalog";

const row: FinderRow = {
  year: 2021,
  brand: { code: 1, name: "Toyota", slug: "toyota" },
  model: { code: 2, name: "Corolla", slug: "corolla" },
  current_price: 1290000,
  nominal_change: 0.48,
  real_change: 0.096,
  start_price: 870000,
  end_period: 202505,
  start_period: 202405,
};

describe("FinderResultList", () => {
  it("links each row to its hesapla page and shows reel change for reel axis", () => {
    render(<FinderResultList rows={[row]} axis="reel" />);
    const link = screen.getByRole("link", { name: /Toyota Corolla/ });
    expect(link).toHaveAttribute("href", "/hesapla/2021/toyota/corolla");
    expect(screen.getByText(/\+%9,6/)).toBeInTheDocument();
  });
  it("omits the change column for fiyat axis", () => {
    render(<FinderResultList rows={[row]} axis="fiyat" />);
    expect(screen.queryByText(/reel/i)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 6: Run component test to verify it fails**

Run: `cd tramerli-frontend && npx vitest run components/FinderResultList.test.tsx`
Expected: FAIL — cannot resolve `@/components/FinderResultList`.

- [ ] **Step 7: Create the component**

`tramerli-frontend/components/FinderResultList.tsx`:
```tsx
import Link from "next/link";
import type { FinderRow } from "@/lib/catalog";
import { formatCurrency, formatSignedPercent } from "@/lib/format";

export function FinderResultList({
  rows,
  axis,
}: {
  rows: FinderRow[];
  axis: "reel" | "fiyat";
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        Şu an gösterilecek sonuç yok. Lütfen daha sonra tekrar deneyin.
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-3 border-b border-border bg-muted px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <span className="w-6 text-center">#</span>
        <span className="flex-1">Araç</span>
        <span className="w-28 text-right">Güncel değer</span>
        {axis === "reel" && <span className="w-28 text-right">Değişim</span>}
      </div>
      <ol>
        {rows.map((r, i) => (
          <li key={`${r.year}-${r.brand.slug}-${r.model.slug}`}>
            <Link
              href={`/hesapla/${r.year}/${r.brand.slug}/${r.model.slug}`}
              prefetch={false}
              className="flex items-center gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
            >
              <span className="w-6 text-center text-sm font-bold text-muted-foreground">
                {i + 1}
              </span>
              <span className="flex-1 truncate font-semibold text-foreground">
                {r.year} {r.brand.name} {r.model.name}
              </span>
              <span className="w-28 text-right font-semibold tabular-nums text-foreground">
                {formatCurrency(r.current_price)}
              </span>
              {axis === "reel" && (
                <span className="w-28 text-right tabular-nums leading-tight">
                  <span
                    className={
                      "block text-sm font-bold " +
                      (r.real_change < 0 ? "text-destructive" : "text-[#1F7A54]")
                    }
                  >
                    reel {formatSignedPercent(r.real_change)}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    nom {formatSignedPercent(r.nominal_change)}
                  </span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
```
Note: `#1F7A54` (measured green for "gain") is the one non-token color the design adds, kept as an inline arbitrary value per the spec.

- [ ] **Step 8: Run component test to verify it passes**

Run: `cd tramerli-frontend && npx vitest run components/FinderResultList.test.tsx`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
cd tramerli-frontend
git add lib/format.ts lib/format.test.ts components/FinderResultList.tsx components/FinderResultList.test.tsx
git commit -m "feat(bul): FinderResultList table + signed-percent/period formatters

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: `/bul/[slug]` preset detail page

**Files:**
- Create: `tramerli-frontend/app/bul/[slug]/page.tsx`
- Test: `tramerli-frontend/app/bul/[slug]/page.test.tsx`

**Interfaces:**
- Consumes: `getPreset` (Task 1), `searchVehicles`/`FinderRow` (Task 1), `FinderResultList` (Task 2), `formatPeriod` (Task 2), `Breadcrumbs`, `JsonLd`, `SITE_URL`/`SITE_NAME`.
- Produces: a `force-dynamic` route + exported `generateMetadata`.

- [ ] **Step 1: Write the failing metadata test**

`tramerli-frontend/app/bul/[slug]/page.test.tsx`:
```tsx
import { describe, it, expect } from "vitest";
import { generateMetadata } from "@/app/bul/[slug]/page";

describe("bul preset page metadata", () => {
  it("sets title + canonical for a known slug", async () => {
    const md = await generateMetadata({
      params: Promise.resolve({ slug: "reel-degerini-koruyan-araclar" }),
    });
    expect(md.title).toMatch(/Reel/i);
    expect(md.alternates?.canonical).toBe("/bul/reel-degerini-koruyan-araclar");
  });
  it("returns empty metadata for an unknown slug", async () => {
    const md = await generateMetadata({ params: Promise.resolve({ slug: "yok" }) });
    expect(md.title).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd tramerli-frontend && npx vitest run "app/bul/[slug]/page.test.tsx"`
Expected: FAIL — cannot resolve the page module.

- [ ] **Step 3: Create the page**

`tramerli-frontend/app/bul/[slug]/page.tsx`:
```tsx
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPreset } from "@/lib/presets";
import { searchVehicles } from "@/lib/catalog";
import { FinderResultList } from "@/components/FinderResultList";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { formatPeriod } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";

// Live on every request: catalog data is read fresh (read-only static cache).
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const preset = getPreset(slug);
  if (!preset) return {};
  return {
    title: preset.title,
    description: preset.description,
    alternates: { canonical: `/bul/${slug}` },
  };
}

export default async function Page({ params }: { params: Params }) {
  const { slug } = await params;
  const preset = getPreset(slug);
  if (!preset) notFound();

  const rows = await searchVehicles({ sort: preset.sort, limit: 25 });

  const url = `${SITE_URL}/bul/${slug}`;
  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: preset.h1,
    description: preset.description,
    url,
    numberOfItems: rows.length,
    itemListElement: rows.map((r, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/hesapla/${r.year}/${r.brand.slug}/${r.model.slug}`,
      name: `${r.year} ${r.brand.name} ${r.model.name}`,
    })),
  };

  const window =
    rows.length > 0 && preset.axis === "reel"
      ? `${formatPeriod(rows[0].start_period)} → ${formatPeriod(rows[0].end_period)}`
      : null;

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <JsonLd data={itemListJsonLd} />
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Araç Bulucu", href: "/bul" },
          { name: preset.h1, href: `/bul/${slug}` },
        ]}
      />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{preset.h1}</h1>
        {window && (
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-secondary-foreground">{window}</span> · 12 aylık reel
            değişim · kaynak: TSB kasko + genel TÜFE
          </p>
        )}
        {preset.axis === "reel" && (
          <p className="text-xs italic text-muted-foreground">
            Reel değer = TSB kasko referans değerinin genel TÜFE ile düzeltilmiş hâli; piyasa satış
            fiyatı değildir. Tutarlar en güncel TÜFE ayının parasıyla.
          </p>
        )}
        <p className="text-[15px] leading-relaxed text-muted-foreground">{preset.intro}</p>
      </header>

      <FinderResultList rows={rows} axis={preset.axis} />

      <p className="text-sm">
        <a href="/bul" className="font-semibold text-gold-deep hover:underline">
          ‹ Tüm listeler (Araç Bulucu)
        </a>
      </p>
    </main>
  );
}
```
Note: `SITE_NAME` is imported for parity with sibling pages even though the title text lives in the preset; if your linter flags it as unused, drop the `SITE_NAME` import.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd tramerli-frontend && npx vitest run "app/bul/[slug]/page.test.tsx"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd tramerli-frontend
git add "app/bul/[slug]/page.tsx" "app/bul/[slug]/page.test.tsx"
git commit -m "feat(bul): preset detail page (force-dynamic, ItemList JSON-LD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: `/bul` hub menu page

**Files:**
- Create: `tramerli-frontend/app/bul/page.tsx`
- Test: `tramerli-frontend/app/bul/page.test.tsx`

**Interfaces:**
- Consumes: `FINDER_PRESETS` (Task 1), `Breadcrumbs`, `SITE_NAME`.
- Produces: a static (sync) menu page listing the 4 presets.

- [ ] **Step 1: Write the failing test**

`tramerli-frontend/app/bul/page.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import Page from "@/app/bul/page";
import { FINDER_PRESETS } from "@/lib/presets";

describe("bul hub", () => {
  it("lists every preset with a link to its page", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: /Araç Bulucu/i })).toBeInTheDocument();
    for (const p of FINDER_PRESETS) {
      const link = screen.getByRole("link", {
        name: new RegExp(p.menuTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      });
      expect(link).toHaveAttribute("href", `/bul/${p.slug}`);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd tramerli-frontend && npx vitest run app/bul/page.test.tsx`
Expected: FAIL — cannot resolve `@/app/bul/page`.

- [ ] **Step 3: Create the hub page**

`tramerli-frontend/app/bul/page.tsx`:
```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { FINDER_PRESETS } from "@/lib/presets";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Araç Bulucu — Değerine Göre Araç Listeleri | ${SITE_NAME}`,
  description:
    "TSB güncel değer verisiyle hazırlanmış araç listeleri: reel değerini koruyan, değer kaybeden, en yüksek ve en düşük değerli araçlar.",
  alternates: { canonical: "/bul" },
};

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Araç Bulucu", href: "/bul" },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Araç Bulucu</h1>
        <p className="text-sm text-muted-foreground">
          Bir kritere tıkla, TSB güncel değer verisiyle hazırlanmış listeyi gör.
        </p>
      </header>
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
                <span className="mt-1 block font-mono text-[11.5px] text-gold-deep">
                  /bul/{p.slug}
                </span>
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
    </main>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd tramerli-frontend && npx vitest run app/bul/page.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd tramerli-frontend
git add app/bul/page.tsx app/bul/page.test.tsx
git commit -m "feat(bul): hub menu page listing the 4 presets

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Sitemap entries + inbound internal links

**Files:**
- Modify: `tramerli-frontend/app/sitemap-pages.xml/route.ts`
- Modify: `tramerli-frontend/app/sitemap-pages.xml/route.test.ts`
- Modify: `tramerli-frontend/components/SiteHeader.tsx`
- Modify: `tramerli-frontend/app/hesapla/[year]/[brand]/[model]/page.tsx`

**Interfaces:**
- Consumes: `PRESET_SLUGS` (Task 1).

- [ ] **Step 1: Write the failing sitemap test**

Add to `tramerli-frontend/app/sitemap-pages.xml/route.test.ts`:
```ts
import { PRESET_SLUGS } from "@/lib/presets";

describe("sitemap includes finder pages", () => {
  it("lists /bul and every preset", async () => {
    const res = GET();
    const body = await res.text();
    expect(body).toContain("https://tramerli.com/bul</loc>");
    for (const slug of PRESET_SLUGS) {
      expect(body).toContain(`https://tramerli.com/bul/${slug}`);
    }
  });
});
```
(Reuse the existing top-of-file imports — `GET` and the vitest `describe/it/expect` are already imported there; add only the `PRESET_SLUGS` import if missing.)

- [ ] **Step 2: Run test to verify it fails**

Run: `cd tramerli-frontend && npx vitest run app/sitemap-pages.xml/route.test.ts`
Expected: FAIL — `/bul` not in output.

- [ ] **Step 3: Add `/bul` + presets to the sitemap**

In `tramerli-frontend/app/sitemap-pages.xml/route.ts`, add the import and the entries:
```ts
import { PRESET_SLUGS } from "@/lib/presets";
```
Insert into the `pages` array (after the `/rehber` guide entries):
```ts
    { loc: `${SITE_URL}/bul`, priority: "0.7" },
    ...PRESET_SLUGS.map((slug) => ({
      loc: `${SITE_URL}/bul/${slug}`,
      priority: "0.7",
    })),
```

- [ ] **Step 4: Run sitemap test to verify it passes**

Run: `cd tramerli-frontend && npx vitest run app/sitemap-pages.xml/route.test.ts`
Expected: PASS.

- [ ] **Step 5: Add the header nav link**

In `tramerli-frontend/components/SiteHeader.tsx`, add an "Araç Bulucu" link before the "Rehber" link (inside `<nav>`):
```tsx
          <Link
            href="/bul"
            className="text-sm font-medium text-primary-foreground/80 transition-colors hover:text-primary-foreground"
          >
            Araç Bulucu
          </Link>
```

- [ ] **Step 6: Add a cross-link from model pages to the hero preset**

In `tramerli-frontend/app/hesapla/[year]/[brand]/[model]/page.tsx`, inside the `<section aria-label="Araç değeri hakkında" ...>` block, add this line after the existing "Kaynak: …" `<p>`:
```tsx
        <p className="text-sm">
          <Link
            href="/bul/reel-degerini-koruyan-araclar"
            prefetch={false}
            className="font-semibold text-gold-deep hover:underline"
          >
            Değerini en iyi koruyan araçlar →
          </Link>
        </p>
```
(`Link` is already imported in this file.)

- [ ] **Step 7: Verify build + full test suite**

Run: `cd tramerli-frontend && npx vitest run && npm run build`
Expected: all tests PASS; build succeeds (the new `/bul` + `/bul/[slug]` routes compile).

- [ ] **Step 8: Commit**

```bash
cd tramerli-frontend
git add app/sitemap-pages.xml/route.ts app/sitemap-pages.xml/route.test.ts components/SiteHeader.tsx "app/hesapla/[year]/[brand]/[model]/page.tsx"
git commit -m "feat(bul): sitemap entries + header nav + model-page cross-link

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

## Self-Review

- **Spec coverage:** `/bul` menu hub (Task 4) ✓; `/bul/[slug]` detail with dense table + reel/nominal + meta line + honesty note (Tasks 2–3) ✓; `ItemList` JSON-LD + Breadcrumbs + force-dynamic (Task 3) ✓; preset registry with semantic slugs (Task 1) ✓; `searchVehicles` client (Task 1) ✓; sitemap + header nav + model-page cross-link distribution (Task 5) ✓; honest "TSB referans, piyasa değil" labeling (Task 3) ✓.
- **Placeholder scan:** none — full code in every step.
- **Type consistency:** `FinderRow` (Task 1) consumed by `FinderResultList` (Task 2) and the detail page (Task 3); `FinderPreset.axis`/`.sort`/`.slug` used consistently across Tasks 1–5; `formatSignedPercent`/`formatPeriod` defined in Task 2 and used in Tasks 2–3.

## Notes

- Build/merge the **backend plan** (`2026-06-30-arac-bulucu-backend.md`) first — these pages call `GET /catalog/search`. Until the backend `cpi_index` is seeded (EVDS step), reel presets return rows only once CPI data exists; price presets work as soon as the endpoint is live.
- Interactive filter UI (year/brand/price controls on `/bul`) is Faz B — not in this plan.
