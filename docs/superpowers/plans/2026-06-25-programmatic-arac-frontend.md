# Programmatic Araç Sayfaları — Plan 2/2: Frontend

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/hesapla/{yıl}/{marka}/{model}` altında, backend katalog API'sini tüketen, ISR ile üretilen SEO araç sayfaları (değer + hazır hesaplayıcı) + hub'lar + sitemap; ve `/hesapla` hesaplayıcısının tam araç seçilince URL'ini kanonik yaprağa senkronlaması.

**Architecture:** Sunucu bileşenleri backend'i iç ağ adresinden (`API_INTERNAL_URL`) çağırır; yapraklar `generateStaticParams=[]` + `dynamicParams=true` + `revalidate` ile ilk istekte üretilip cache'lenir. Hub'lar build'de statik. Tek `VehicleCalculator` client bileşeni hem `/hesapla` hem yapraklarda kullanılır, URL'den dolar ve tam seçimde shallow URL senkronu yapar.

**Tech Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Vitest + RTL, shadcn/radix (mevcut bileşenler).

## Global Constraints

- **AGENTS.md (ZORUNLU):** "This is NOT the Next.js you know." Her görevde kod yazmadan önce ilgili `node_modules/next/dist/docs/01-app/...` sayfasını OKU. Görev başına okunacak doküman görevde belirtilmiştir.
- Backend katalog API'si (zaten `main`'de, canlı `http://localhost:8080`):
  - `GET /catalog/{year}` → `[{code:number,name:string,slug:string}]`
  - `GET /catalog/{year}/{brandSlug}` → `[{code,name,slug}]` (bilinmeyen marka → 404)
  - `GET /catalog/{year}/{brandSlug}/{modelSlug}` → `{year, brand:{code,name,slug}, model:{code,name,slug}, current_price:number, price_valid_from:string, price_valid_to:string, years:number[]}` (bilinmeyen → 404)
  - `GET /catalog/{year}/urls` → `[{brand_slug:string, model_slug:string}]`
  - **`years` her zaman `number[]` ve döndürülen her araç için boş değildir** (≥1).
- URL: `/hesapla/{year}/{brandSlug}/{modelSlug}` (yıl→marka→model). Saf slug; slug backend'ten gelir, frontend slug ÜRETMEZ.
- Açık uzay: geçerli kombinasyon render; çözülemeyen → en yakın geçerli üst sayfaya yönlendir (model yok → `/hesapla/{year}/{brand}`; marka yok → `/hesapla/{year}`; yıl yok → `/hesapla`).
- Hesaplama her zaman canlı (mevcut `calculate()`); tramerler URL'e YAZILMAZ.
- Mevcut `metadataBase`, `JsonLd`, `SITE_URL/SITE_NAME` ([lib/site.ts](../../lib/site.ts)) yeniden kullanılır.
- Sunucu fetch'leri iç ağ adresini kullanır (`API_INTERNAL_URL`); tarayıcı fetch'leri mevcut `NEXT_PUBLIC_API_URL`'i kullanır.

## File Structure

- `lib/catalog.ts` — sunucu/tarayıcı taban seçimi + tipli katalog istemcisi (yeni).
- `components/Breadcrumbs.tsx` — görünür breadcrumb + `BreadcrumbList` JSON-LD verisi (yeni).
- `components/VehicleCalculator.tsx` — URL'den dolan, tam seçimde URL senkronlayan hesaplayıcı (yeni; mevcut parçaları sarar).
- `app/hesapla/page.tsx` — satır-içi mantık `VehicleCalculator`'a taşınır (değişir).
- `app/hesapla/[year]/page.tsx` — yıl hub (yeni).
- `app/hesapla/[year]/[brand]/page.tsx` — yıl+marka hub (yeni).
- `app/hesapla/[year]/[brand]/[model]/page.tsx` — yaprak, ISR (yeni).
- `app/sitemap.ts` — araç sitemap'leri `generateSitemaps` ile (değişir).
- `app/api/revalidate/route.ts` — token korumalı tazeleme (yeni).
- `docker-compose.yml` — frontend'e `API_INTERNAL_URL` (değişir, repo kökü).

---

### Task 1: Katalog istemcisi (lib/catalog.ts)

**OKU önce:** `node_modules/next/dist/docs/01-app/01-getting-started/06-fetching-data.md` (fetch + cache/tags), `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidateTag.md`.

**Files:**
- Create: `lib/catalog.ts`
- Test: `lib/catalog.test.ts`

**Interfaces:**
- Produces:
  - `type CatalogItem = { code: number; name: string; slug: string }`
  - `type Vehicle = { year: number; brand: CatalogItem; model: CatalogItem; current_price: number; price_valid_from: string; price_valid_to: string; years: number[] }`
  - `type UrlPair = { brand_slug: string; model_slug: string }`
  - `function catalogBase(): string` — sunucuda `API_INTERNAL_URL`, yoksa `NEXT_PUBLIC_API_URL`.
  - `getCatalogBrands(year: number): Promise<CatalogItem[]>`
  - `getCatalogModels(year: number, brandSlug: string): Promise<CatalogItem[]>`
  - `getVehicle(year: number, brandSlug: string, modelSlug: string): Promise<Vehicle | null>` (404 → null)
  - `getYearUrls(year: number): Promise<UrlPair[]>`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { getVehicle, getCatalogBrands } from "./catalog";

beforeEach(() => { vi.restoreAllMocks(); process.env.API_INTERNAL_URL = "http://backend:8080"; });

describe("catalog client", () => {
  it("getCatalogBrands returns parsed items", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ code: 3, name: "ALFA", slug: "alfa" }]), { status: 200 })));
    const brands = await getCatalogBrands(2020);
    expect(brands[0].slug).toBe("alfa");
    expect((fetch as any).mock.calls[0][0]).toContain("http://backend:8080/catalog/2020");
  });

  it("getVehicle returns null on 404", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not found", { status: 404 })));
    expect(await getVehicle(2020, "alfa", "nope")).toBeNull();
  });

  it("getVehicle parses the vehicle payload", async () => {
    const payload = { year: 2020, brand: { code: 3, name: "ALFA", slug: "alfa" },
      model: { code: 143, name: "147", slug: "147" }, current_price: 1000000,
      price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2019, 2020] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 })));
    const v = await getVehicle(2020, "alfa", "147");
    expect(v?.current_price).toBe(1000000);
    expect(v?.years).toEqual([2019, 2020]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/catalog.test.ts`
Expected: FAIL — module/exports not found.

- [ ] **Step 3: Write minimal implementation**

```ts
export type CatalogItem = { code: number; name: string; slug: string };
export type Vehicle = {
  year: number;
  brand: CatalogItem;
  model: CatalogItem;
  current_price: number;
  price_valid_from: string;
  price_valid_to: string;
  years: number[];
};
export type UrlPair = { brand_slug: string; model_slug: string };

// Server components must call the backend over the internal Docker network;
// the browser uses the public URL. API_INTERNAL_URL is only set server-side.
export function catalogBase(): string {
  const url = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;
  if (!url) throw new Error("API base URL is not set");
  return url.replace(/\/$/, "");
}

// Tag fetches by year so revalidateTag(`catalog-<year>`) can refresh a month's pages.
async function get<T>(path: string, year: number): Promise<T | null> {
  const res = await fetch(catalogBase() + path, {
    next: { revalidate: 86400, tags: [`catalog-${year}`] },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`catalog ${path} failed (${res.status})`);
  return (await res.json()) as T;
}

export async function getCatalogBrands(year: number): Promise<CatalogItem[]> {
  return (await get<CatalogItem[]>(`/catalog/${year}`, year)) ?? [];
}
export async function getCatalogModels(year: number, brandSlug: string): Promise<CatalogItem[]> {
  return (await get<CatalogItem[]>(`/catalog/${year}/${brandSlug}`, year)) ?? [];
}
export async function getVehicle(year: number, brandSlug: string, modelSlug: string): Promise<Vehicle | null> {
  return get<Vehicle>(`/catalog/${year}/${brandSlug}/${modelSlug}`, year);
}
export async function getYearUrls(year: number): Promise<UrlPair[]> {
  return (await get<UrlPair[]>(`/catalog/${year}/urls`, year)) ?? [];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/catalog.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/catalog.ts lib/catalog.test.ts
git commit -m "feat(fe): add server-side catalog API client"
```

---

### Task 2: Breadcrumbs bileşeni + JSON-LD

**Files:**
- Create: `components/Breadcrumbs.tsx`
- Test: `components/Breadcrumbs.test.tsx`

**Interfaces:**
- Consumes: `SITE_URL` ([lib/site.ts](../../lib/site.ts)), `JsonLd` ([components/JsonLd.tsx](../../components/JsonLd.tsx)).
- Produces: `type Crumb = { name: string; href: string }`; `function Breadcrumbs({ items }: { items: Crumb[] }): JSX.Element` — görünür nav (her biri son hariç link) + `BreadcrumbList` JSON-LD.

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { Breadcrumbs } from "./Breadcrumbs";

describe("Breadcrumbs", () => {
  it("renders links for all but the last crumb and a JSON-LD BreadcrumbList", () => {
    const { container } = render(
      <Breadcrumbs items={[
        { name: "Ana sayfa", href: "/" },
        { name: "2020", href: "/hesapla/2020" },
        { name: "BMW", href: "/hesapla/2020/bmw" },
        { name: "520i", href: "/hesapla/2020/bmw/520i" },
      ]} />,
    );
    expect(screen.getByRole("link", { name: "BMW" })).toHaveAttribute("href", "/hesapla/2020/bmw");
    // last crumb is current page → not a link
    expect(screen.queryByRole("link", { name: "520i" })).toBeNull();
    const ld = container.querySelector('script[type="application/ld+json"]');
    expect(ld?.textContent).toContain('"@type":"BreadcrumbList"');
    expect(ld?.textContent).toContain('"position":4');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/Breadcrumbs.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

```tsx
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { SITE_URL } from "@/lib/site";

export type Crumb = { name: string; href: string };

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.href}`,
    })),
  };
  return (
    <nav aria-label="breadcrumb" className="text-xs text-muted-foreground">
      <JsonLd data={jsonLd} />
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={c.href} className="flex items-center gap-1.5">
              {last ? (
                <span aria-current="page" className="text-foreground">{c.name}</span>
              ) : (
                <Link href={c.href} className="hover:text-foreground">{c.name}</Link>
              )}
              {!last && <span aria-hidden="true">›</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/Breadcrumbs.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/Breadcrumbs.tsx components/Breadcrumbs.test.tsx
git commit -m "feat(fe): add Breadcrumbs with BreadcrumbList JSON-LD"
```

---

### Task 3: VehicleSelect → katalog+slug; /hesapla URL senkronu

**OKU önce:** `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-router.md` (client navigation; shallow URL update via `window.history.replaceState`).

**Reality (mevcut kodu OKU):** `/hesapla` cascade'i `components/VehicleSelect.tsx` — Yıl `NativeSelect`, **Marka/Model aranabilir combobox** (`SearchableSelect`). Bu UX KORUNUR. Sadece (a) Marka/Model veri kaynağını `lib/api` (kod) → `lib/catalog` (slug taşır) yapıp slug'ları emit ediyoruz, (b) sayfaya URL senkronu ekliyoruz. Yaprağın sabit-araç hesaplayıcısı Task 4'tedir. Mevcut `app/hesapla/page.tsx` ve `components/VehicleSelect.tsx` ve `components/VehicleSelect.test.tsx` ve `app/hesapla/page.test.tsx`'i OKU.

**Files:**
- Modify: `components/VehicleSelect.tsx`
- Modify: `components/VehicleSelect.test.tsx`
- Modify: `app/hesapla/page.tsx`
- Modify: `app/hesapla/page.test.tsx`

**Interfaces:**
- Consumes: `getCatalogBrands`, `getCatalogModels`, `CatalogItem` (Task 1); existing `getYears` (lib/api) unchanged; `SearchableSelect`/`NativeSelect` unchanged (they read `{code,name}`; `CatalogItem` is a superset).
- Produces (CHANGED): `type VehicleSelection = { year: number | null; brandCode: number | null; modelCode: number | null; brandSlug: string | null; modelSlug: string | null }`.

**Behavior:**
- `getYears()` from `lib/api` (unchanged). On year → `getCatalogBrands(year)` stored as `CatalogItem[]`. On brand (selected by code) → find that brand's `CatalogItem` → `getCatalogModels(year, brand.slug)`. On model → likewise.
- `onChange` emits the selection INCLUDING the selected brand's/model's `slug` (looked up by code from the stored catalog items; `null` when unset).
- `app/hesapla/page.tsx`: a `useEffect` on the selection — when `year && brandSlug && modelSlug` all set → `window.history.replaceState(null, "", \`/hesapla/${year}/${brandSlug}/${modelSlug}\`)`; else if `window.location.pathname !== "/hesapla"` → reset to `/hesapla`. Shallow only (NO router navigation). Calculation unchanged (live `calculate` with codes); tramers never touch the URL.

- [ ] **Step 1: Write the failing tests (replace the existing page tests; combobox interaction + URL sync)**

In `app/hesapla/page.test.tsx`, replace the mocks + tests with:

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Page from "@/app/hesapla/page";

vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012]),
  calculate: vi.fn(async () => ({
    current_price: 513536, total_ratio: 0.2562, current_tramer: 131598,
    tramerli_value: 381938, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
  })),
}));
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn(async () => [{ code: 3, name: "ALFA", slug: "alfa" }]),
  getCatalogModels: vi.fn(async () => [{ code: 210, name: "147", slug: "147" }]),
}));

async function selectFullVehicle() {
  await waitFor(() => screen.getByRole("option", { name: "2012" }));
  fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });
  fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
  fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));
  fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
  fireEvent.click(await screen.findByRole("option", { name: "147" }));
}

describe("Hesapla page", () => {
  beforeEach(() => { vi.clearAllMocks(); window.history.replaceState(null, "", "/hesapla"); });

  it("syncs the URL to the canonical leaf once a full vehicle is selected", async () => {
    render(<Page />);
    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });
    expect(window.location.pathname).toBe("/hesapla"); // partial
    await selectFullVehicle();
    await waitFor(() => expect(window.location.pathname).toBe("/hesapla/2012/alfa/147"));
  });

  it("selects a vehicle, calculates, and shows the result", async () => {
    render(<Page />);
    await selectFullVehicle();
    fireEvent.click(screen.getByRole("button", { name: /hesapla/i }));
    await waitFor(() => screen.getByText(/381\.938/));
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run app/hesapla/page.test.tsx`
Expected: FAIL (catalog not yet used; URL not synced).

- [ ] **Step 3: Update `components/VehicleSelect.tsx`**

Apply these changes to the existing file (keep the searchable-combobox UX):
- Imports: drop `getBrands, getModels, type Brand, type Model` from `@/lib/api`; keep `getYears`. Add `import { getCatalogBrands, getCatalogModels, type CatalogItem } from "@/lib/catalog"`.
- `brands`/`models` state become `CatalogItem[]`.
- Extend `VehicleSelection` to include `brandSlug: string | null; modelSlug: string | null`.
- Add a small emit helper that builds the selection, resolving slugs by code:

```tsx
function emit(next: { year: number | null; brandCode: number | null; modelCode: number | null }) {
  const brandSlug = brands.find((b) => b.code === next.brandCode)?.slug ?? null;
  const modelSlug = models.find((m) => m.code === next.modelCode)?.slug ?? null;
  onChange({ ...next, brandSlug, modelSlug });
}
```

- `onYear`: `const result = await getCatalogBrands(y)` (instead of `getBrands`); reset brand/model; `emit({ year: y, brandCode: null, modelCode: null })`.
- `onBrand`: resolve the brand's slug from `brands`, then `await getCatalogModels(year, brand.slug)`; `emit({ year, brandCode: code, modelCode: null })`.
- `onModel`: `emit({ year, brandCode, modelCode: code })`.
(Keep the request-id stale-guard pattern, error handling, and JSX exactly as-is.)

- [ ] **Step 4: Add URL sync to `app/hesapla/page.tsx`**

The page already holds `vehicle: VehicleSelection`. Add:

```tsx
useEffect(() => {
  const { year, brandSlug, modelSlug } = vehicle;
  if (year && brandSlug && modelSlug) {
    window.history.replaceState(null, "", `/hesapla/${year}/${brandSlug}/${modelSlug}`);
  } else if (window.location.pathname !== "/hesapla") {
    window.history.replaceState(null, "", "/hesapla");
  }
}, [vehicle]);
```

(Leave the heading/intro, calculate flow, and `ResultCard` unchanged.)

- [ ] **Step 5: Update `components/VehicleSelect.test.tsx`**

Switch its mock from `@/lib/api` brand/model functions to `@/lib/catalog` (`getCatalogBrands`/`getCatalogModels` returning items WITH `slug`), keep `getYears` mocked from `@/lib/api`. If it asserts the emitted selection, assert `brandSlug`/`modelSlug` are included.

- [ ] **Step 6: Run tests**

Run: `npx vitest run app/hesapla/page.test.tsx components/VehicleSelect.test.tsx` then `npm test`
Expected: PASS, full suite green.

- [ ] **Step 7: Commit**

```bash
git add components/VehicleSelect.tsx components/VehicleSelect.test.tsx app/hesapla/page.tsx app/hesapla/page.test.tsx
git commit -m "feat(fe): VehicleSelect catalog+slug source; /hesapla URL sync"
```

---

### Task 4: Yaprak sayfa (ISR) `app/hesapla/[year]/[brand]/[model]/page.tsx`

**OKU önce:** `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-static-params.md`, `.../03-file-conventions/02-route-segment-config/dynamicParams.md`, `.../04-functions/not-found.md`, `.../04-functions/redirect.md`, `.../04-functions/generate-metadata.md`.

**Files:**
- Create: `components/VehicleCalculator.tsx` (fixed-car calculator — the leaf's only consumer)
- Create: `components/VehicleCalculator.test.tsx`
- Create: `app/hesapla/[year]/[brand]/[model]/page.tsx`
- Test: `app/hesapla/[year]/[brand]/[model]/page.test.tsx`

**Interfaces:**
- Consumes: `getVehicle`, `getCatalogModels` (Task 1), `Breadcrumbs` (Task 2), `JsonLd`, `SITE_URL`, `formatTRY`-style helper ([lib/format.ts](../../lib/format.ts)).
- Creates `components/VehicleCalculator.tsx` — **fixed-car** calculator (no cascade; the car is known). Props: `{ year: number; brand: { code: number; name: string }; model: { code: number; name: string } }`. Renders `TramerRows` + a "Hesapla" button calling `calculate({ brand_code: brand.code, model_code: model.code, year, tramers })` + `ResultCard`. Reuses existing `TramerRows`/`ResultCard`/`Button`/`Card`/`Alert`. `"use client"`.

**Copy direction (user-set):** leaf H1/title use **"Güncel Piyasa Değeri"** (the user steered landing/hesapla copy toward "güncel piyasa değeri" / "araç değerleme"); description may mention TSB kasko + tramer for accuracy.

**Behavior (leaf page):**
- `export const dynamicParams = true; export const revalidate = 86400;`
- `export async function generateStaticParams() { return []; }` (yapraklar ilk istekte üretilir — ISR).
- `Page({ params })`: `await params` → `{year, brand, model}`. `const v = await getVehicle(Number(year), brand, model)`. If `!v` → `redirect(\`/hesapla/${year}/${brand}\`)` (en yakın geçerli üst). If `v.brand.slug !== brand || v.model.slug !== model` → `redirect` to the canonical leaf. Render: Breadcrumbs (Ana sayfa › year › brand › model), `<h1>{year} {v.brand.name} {v.model.name} Güncel Piyasa Değeri</h1>`, the value (`v.current_price`, tr-TR via [lib/format.ts](../../lib/format.ts)) + validity window, `<VehicleCalculator year={v.year} brand={v.brand} model={v.model} />`, internal links (other years of this model from `v.years`, each `/hesapla/{y}/{v.brand.slug}/{v.model.slug}`; other models of this year+brand from `getCatalogModels`), and `JsonLd` Vehicle/Product (`offers` = current_price/TRY) + (Breadcrumbs already emits BreadcrumbList).
- `generateMetadata`: title `"{year} {brand} {model} Güncel Piyasa Değeri | Tramerli"`, description templated, `alternates.canonical: \`/hesapla/${year}/${v.brand.slug}/${v.model.slug}\``. If `!v`, minimal metadata (the page redirects anyway).
- The leaf is its OWN component; it does NOT reuse `app/hesapla/page.tsx` (so no mount-time URL reset applies here).

- [ ] **Step 1a: Build `components/VehicleCalculator.tsx` (fixed-car) test-first**

```tsx
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/api", () => ({
  calculate: vi.fn(async () => ({
    current_price: 1650000, total_ratio: 0, current_tramer: 0,
    tramerli_value: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
  })),
}));
import { VehicleCalculator } from "./VehicleCalculator";
import { calculate } from "@/lib/api";

it("calculates for the fixed car using its codes", async () => {
  render(<VehicleCalculator year={2020} brand={{ code: 3, name: "BMW" }} model={{ code: 520, name: "520I" }} />);
  fireEvent.click(screen.getByRole("button", { name: /hesapla/i }));
  await waitFor(() => expect(calculate).toHaveBeenCalledWith(
    expect.objectContaining({ brand_code: 3, model_code: 520, year: 2020 })));
});
```

Run `npx vitest run components/VehicleCalculator.test.tsx` → FAIL → implement (use TramerRows for tramer rows; Button triggers calculate; show ResultCard) → PASS.

- [ ] **Step 1b: Write the failing leaf-page test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getVehicle: vi.fn().mockResolvedValue({
    year: 2020, brand: { code: 3, name: "BMW", slug: "bmw" }, model: { code: 520, name: "520I", slug: "520i" },
    current_price: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2019, 2020, 2021] }),
  getCatalogModels: vi.fn().mockResolvedValue([{ code: 520, name: "520I", slug: "520i" }]),
}));
vi.mock("@/components/VehicleCalculator", () => ({ VehicleCalculator: () => <div data-testid="calc" /> }));

import Page from "./page";

it("renders the H1 with the value-oriented title and embeds the calculator", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }) });
  render(ui);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("BMW 520I Güncel Piyasa Değeri");
  expect(screen.getByTestId("calc")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run "app/hesapla/[year]/[brand]/[model]/page.test.tsx"`
Expected: FAIL — page module not found.

- [ ] **Step 3: Implement the page** per Behavior above (read the docs listed first; `redirect`/`notFound` are imported from `next/navigation`; metadata via `generateMetadata`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run "app/hesapla/[year]/[brand]/[model]/page.test.tsx"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/hesapla/[year]/[brand]/[model]/"
git commit -m "feat(fe): ISR vehicle leaf page with value, calculator, JSON-LD, canonical"
```

---

### Task 5: Hub sayfaları (yıl + yıl/marka)

**OKU önce:** `generate-static-params.md`, `generate-metadata.md` (same as Task 4).

**Files:**
- Create: `app/hesapla/[year]/page.tsx`, `app/hesapla/[year]/[brand]/page.tsx`
- Test: `app/hesapla/[year]/page.test.tsx`

**Behavior:**
- Year hub: `generateStaticParams` → years 2005..NOW_YEAR (static). Fetch `getCatalogBrands(year)`; if empty → `notFound()`. `<h1>{year} Model Araçların Güncel Kasko Değeri</h1>`, Breadcrumbs, list each brand linking to `/hesapla/{year}/{brand.slug}`. `generateMetadata` with canonical `/hesapla/{year}`.
- Brand hub: `generateStaticParams` → `[]` + `dynamicParams=true` (too many year×brand combos to prebuild; ISR). `revalidate=86400`. Fetch `getCatalogModels(year, brand)`; if empty → `redirect(\`/hesapla/${year}\`)`. `<h1>{year} {BrandName} Modelleri ve Güncel Kasko Değerleri</h1>` (brand name from the first model's payload is unavailable here — derive by fetching `getCatalogBrands(year)` and matching slug, or accept the slug uppercased; prefer matching `getCatalogBrands`). List models linking to leaves. Breadcrumbs + canonical.

- [ ] **Step 1: Write the failing test** (year hub renders brand links)

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn().mockResolvedValue([{ code: 3, name: "BMW", slug: "bmw" }]),
}));
import Page from "./page";
it("year hub lists brands linking to brand hubs", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020" }) });
  render(ui);
  expect(screen.getByRole("link", { name: "BMW" })).toHaveAttribute("href", "/hesapla/2020/bmw");
});
```

- [ ] **Step 2: Run** `npx vitest run "app/hesapla/[year]/page.test.tsx"` → FAIL.
- [ ] **Step 3: Implement both hub pages** per Behavior.
- [ ] **Step 4: Run** the test → PASS.
- [ ] **Step 5: Commit**

```bash
git add "app/hesapla/[year]/page.tsx" "app/hesapla/[year]/[brand]/page.tsx" "app/hesapla/[year]/page.test.tsx"
git commit -m "feat(fe): year and year+brand hub pages"
```

---

### Task 6: Araç sitemap'leri (generateSitemaps) + robots

**OKU önce:** `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/01-metadata/sitemap.md`, `.../04-functions/generate-sitemaps.md`.

**Files:**
- Create: `app/hesapla/sitemap.ts` (per-year split via `generateSitemaps`)
- Modify: `app/robots.ts` (zaten sitemap index'i işaret ediyor — değişiklik gerekmeyebilir; doğrula)
- Test: yok (build çıktısı Task 8'de doğrulanır — sitemap route'ları için unit test pratik değil)

**Behavior:**
- `export async function generateSitemaps()` → `[{id: 2005}, ..., {id: NOW_YEAR}]` (yıl başına bir sitemap).
- `export default async function sitemap({ id })` → `id` yılına ait `getYearUrls(id)` çağrısı; her çift için `{ url: \`${SITE_URL}/hesapla/${p.brand_slug}/${p.model_slug}\`, changeFrequency: "monthly" }` + yıl hub'ı + yıl-marka hub'ları (markalar `getCatalogBrands`'tan). `export const revalidate = 86400`.
- NOT: `id` v16'da Promise olabilir (sitemap.md Version History) — `const year = Number(await id)` ile çöz.

- [ ] **Step 1: Implement** `app/hesapla/sitemap.ts` per Behavior (read the docs first; mind the `id` Promise note).
- [ ] **Step 2: Build check** `npm run build` — confirm `/hesapla/sitemap/[id].xml` routes appear and the root build succeeds.
- [ ] **Step 3: Commit**

```bash
git add "app/hesapla/sitemap.ts" app/robots.ts
git commit -m "feat(fe): per-year vehicle sitemaps via generateSitemaps"
```

---

### Task 7: Tazeleme route'u `app/api/revalidate/route.ts`

**OKU önce:** `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`, `.../04-functions/revalidateTag.md`.

**Files:**
- Create: `app/api/revalidate/route.ts`
- Test: `app/api/revalidate/route.test.ts`

**Behavior:**
- `POST /api/revalidate?year=2024` with header `x-revalidate-token: <REVALIDATE_TOKEN env>`. Wrong/missing token → 401. Valid → `revalidateTag(\`catalog-${year}\`)` and return `{ revalidated: true, year }`. Missing year → 400.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi } from "vitest";
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
import { POST } from "./route";
import { revalidateTag } from "next/cache";

const req = (token?: string, year = "2024") =>
  new Request(`http://x/api/revalidate?year=${year}`, { method: "POST", headers: token ? { "x-revalidate-token": token } : {} });

describe("revalidate route", () => {
  it("401 without the right token", async () => {
    process.env.REVALIDATE_TOKEN = "secret";
    const res = await POST(req("wrong"));
    expect(res.status).toBe(401);
  });
  it("revalidates the year tag with the right token", async () => {
    process.env.REVALIDATE_TOKEN = "secret";
    const res = await POST(req("secret"));
    expect(res.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith("catalog-2024");
  });
});
```

- [ ] **Step 2: Run** `npx vitest run app/api/revalidate/route.test.ts` → FAIL.
- [ ] **Step 3: Implement** the route handler per Behavior.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit**

```bash
git add app/api/revalidate/route.ts app/api/revalidate/route.test.ts
git commit -m "feat(fe): token-protected revalidate route (revalidateTag by year)"
```

---

### Task 8: Docker env + canlı e2e doğrulama

**Files:**
- Modify: `docker-compose.yml` (repo kökü `/Users/suphero/Projects/suphero/tramerli/docker-compose.yml`)
- Test: yok (manuel e2e)

- [ ] **Step 1: Add `API_INTERNAL_URL` to the frontend service**

In `docker-compose.yml` under `frontend.environment` (add the block if absent):

```yaml
    environment:
      API_INTERNAL_URL: http://backend:8080
```

(Runtime env — server-side only; not a build arg.)

- [ ] **Step 2: Rebuild frontend (and backend if not already on latest main)**

```bash
docker compose -f /Users/suphero/Projects/suphero/tramerli/docker-compose.yml up -d --build frontend
```

- [ ] **Step 3: Live-verify (wait for ready, then curl)**

```bash
until curl -sf -o /dev/null http://localhost:3000/ 2>/dev/null; do sleep 1; done
# Leaf renders the value server-side (pick a real brand/model from the catalog):
curl -s http://localhost:3000/hesapla/2024/adria/matrix-plus-670-sl-plus-motokaravan | grep -o 'Güncel Kasko Değeri' | head -1
curl -s http://localhost:3000/hesapla/2024/adria/matrix-plus-670-sl-plus-motokaravan | grep -o '"@type":"[^"]*"' | sort -u
# Canonical present:
curl -s http://localhost:3000/hesapla/2024/adria/matrix-plus-670-sl-plus-motokaravan | grep -o 'rel="canonical" href="[^"]*"'
# Year hub lists brands; invalid model redirects to brand hub (3xx then 200):
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/hesapla/2024
curl -s -o /dev/null -w "%{http_code}\n" -L http://localhost:3000/hesapla/2024/adria/zzznope
# Sitemap for a year:
curl -s http://localhost:3000/hesapla/sitemap/2024.xml | head -c 300
```

Expected: H1 phrase present; JSON-LD includes `Vehicle`/`Product` + `BreadcrumbList`; canonical correct; year hub 200; invalid model → redirect to `/hesapla/2024/adria` (200 after `-L`); sitemap XML lists `/hesapla/2024/...` URLs.

- [ ] **Step 4: Commit (compose file is at repo root; commit if tracked, else note)**

```bash
git -C /Users/suphero/Projects/suphero/tramerli add docker-compose.yml 2>/dev/null && git -C /Users/suphero/Projects/suphero/tramerli commit -m "chore: API_INTERNAL_URL for frontend server-side catalog calls" || echo "compose not tracked in a repo; change applied in place"
```

---

## Self-Review

**Spec coverage (vs 2026-06-25-programmatic-arac-sayfalari-design.md):**
- `/hesapla/{year}/{brand}/{model}` yaprak, ISR, değer + hazır hesaplayıcı + JSON-LD + canonical → Task 4. ✓
- Hub'lar (yıl, yıl+marka) → Task 5. ✓
- URL senkronu (tam seçimde shallow), tramer URL'e yazılmaz → Task 3. ✓
- Server-side API tabanı (API_INTERNAL_URL) → Task 1 + Task 8. ✓
- Sitemap (yıla bölünmüş) → Task 6. ✓
- Komutla tazeleme (revalidateTag) → Task 7 (+ Task 1 fetch'leri `catalog-<year>` tag'liyor). ✓
- Breadcrumb + JSON-LD → Task 2 + Task 4/5. ✓
- 404 yerine en yakın üst sayfaya yönlendirme → Task 4 (redirect). ✓
- Açıklama metni tonu: yaprakta şablon; **kullanıcıyla netleştirilecek** (Task 4 implementasyonundan önce controller sorar).

**Placeholder scan:** Task 3 ve Task 4'ün "Implement … per Behavior" adımları prose; bunlar tek bileşen/sayfa olduğundan ve mevcut `app/hesapla/page.tsx` birebir örnek olduğundan kabul edilebilir — ama implementer'a mevcut dosyayı referans verildi. Test ve imzalar tam.

**Tip tutarlılığı:** `CatalogItem`/`Vehicle`/`UrlPair` Task 1'de tanımlı; Task 3/4/5/6 aynı tipleri tüketir. `Crumb` Task 2'de; Task 4/5 kullanır.

**Açık karar (controller → kullanıcı, Task 4 öncesi):** yaprak "modele özel açıklama" metninin tonu (FAQ'taki gibi birlikte yazılacak).
