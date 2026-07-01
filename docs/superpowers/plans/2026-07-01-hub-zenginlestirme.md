# Faz 2-C — Hub Zenginleştirme — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enrich the year hub (`/hesapla/[yıl]`) and brand hub (`/hesapla/[yıl]/[marka]`) with value stats + priced model lists + cross-links, and add a homepage "browse by year/brand" entry — fed by two small backend aggregate endpoints.

**Architecture:** Two new backend aggregate endpoints (`/catalog/{yıl}/summary`, `/catalog/{yıl}/{marka}/summary`) return value range/counts and priced models via single indexed queries, cached in-memory (24h TTL, self-invalidating on deploy — same pattern as the preset search cache). The frontend hubs render stat boxes + intro + a priced model list + `/bul` cross-links; a `BrowseByYear` block on the landing page links all year hubs and all brand hubs (collapsible "Tümünü gör").

**Tech Stack:** Go 1.26 (net/http ServeMux, pgx/v5), PostgreSQL; Next.js App Router (OpenNext/Cloudflare), React 19, Tailwind v4, Vitest.

## Global Constraints

- Cross-repo. **Backend (`tramerli-backend`) tasks first; deploy before frontend.** Frontend (`tramerli-frontend`).
- `AGENTS.md`: "This is NOT the Next.js you know" — mirror EXISTING pages, don't invent APIs.
- Data pages stay `force-dynamic` (read-only static cache; same as existing hubs/leaf).
- `period` = `YYYYMM` int; "current" values = the latest period (`latestPricePeriod`, already in `internal/db/store.go`).
- Summary endpoints are **unfiltered** → cache in-memory with `presetCacheTTL` (24h; already defined in `internal/api/search.go`); self-invalidates on deploy.
- Slugs come from the backend (year-scoped brand, (year,brand)-scoped model) via existing `slugMaps` — links must resolve like `catalogVehicle` (no 404s).
- Money shown with existing `formatCurrency` (`lib/format.ts`). Freshness stamp with `formatMonthYear` / `formatPriceValidity`.
- Copy: TSB-anchored, tramer-framed, honest; browse block goes BELOW the hero/form (answer-first).
- Backend tests: `go test ./...` (Docker for testcontainers). Frontend: `npx vitest run` + `npm run build`.
- Spec: `docs/superpowers/specs/2026-07-01-hub-zenginlestirme-design.md`; visual: sibling `...-mockup.html`.

## File structure

**Backend (`tramerli-backend`):**
- `internal/db/store.go` — add `YearSummary`, `BrandModelsWithPrice` (+ types).
- `internal/api/summary.go` (new) — 2 handlers + `cachedSummary` helper.
- `internal/api/handlers.go` — `Querier` += 2 methods; router += 2 routes; handlers struct += summary cache.
- `internal/api/handlers_test.go` — fakeStore += 2 methods.
- `internal/db/summary_test.go` (new), `internal/api/summary_test.go` (new).

**Frontend (`tramerli-frontend`):**
- `lib/catalog.ts` — add `getYearSummary`, `getBrandSummary` (+ types).
- `components/HubModelList.tsx` (new) — priced model rows.
- `components/BrowseByYear.tsx` (new, client) — homepage browse block.
- `app/hesapla/[year]/page.tsx`, `app/hesapla/[year]/[brand]/page.tsx` — enrich.
- `app/page.tsx` — mount `BrowseByYear`.
- Tests alongside.

---

## PART A — Backend (`tramerli-backend`)

### Task 1: `YearSummary` + `GET /catalog/{year}/summary` (with summary cache)

**Files:**
- Modify: `tramerli-backend/internal/db/store.go`
- Create: `tramerli-backend/internal/api/summary.go`
- Modify: `tramerli-backend/internal/api/handlers.go` (Querier, route, struct+init)
- Modify: `tramerli-backend/internal/api/handlers_test.go` (fakeStore)
- Test: `tramerli-backend/internal/db/summary_test.go`, `tramerli-backend/internal/api/summary_test.go`

**Interfaces — Produces:**
```go
// store.go
type YearSummary struct {
	MinPrice   int64  `json:"min_price"`
	MaxPrice   int64  `json:"max_price"`
	BrandCount int    `json:"brand_count"`
	ModelCount int    `json:"model_count"`
	ValidFrom  string `json:"valid_from"`
	ValidTo    string `json:"valid_to"`
}
func (s *Store) YearSummary(ctx context.Context, year int) (YearSummary, bool, error)
// handlers.go: Querier += YearSummary; route GET /catalog/{year}/summary
```

- [ ] **Step 1: Write the failing store test**

`tramerli-backend/internal/db/summary_test.go`:
```go
package db

import (
	"context"
	"testing"
)

func TestYearSummary(t *testing.T) {
	s := newTestStore(t)
	seedSearch(t, s) // brands AAA(10)/BBB(20), models M1/M2 year 2021, prices at 202405 & 202505
	ctx := context.Background()

	sum, ok, err := s.YearSummary(ctx, 2021)
	if err != nil || !ok {
		t.Fatalf("YearSummary: ok=%v err=%v", ok, err)
	}
	// latest period is 202505: AAA/M1=1.5M, BBB/M2=1.3M
	if sum.MinPrice != 1300000 || sum.MaxPrice != 1500000 {
		t.Fatalf("range = %d–%d, want 1300000–1500000", sum.MinPrice, sum.MaxPrice)
	}
	if sum.BrandCount != 2 || sum.ModelCount != 2 {
		t.Fatalf("counts = %d brand / %d model, want 2/2", sum.BrandCount, sum.ModelCount)
	}
	if sum.ValidFrom != "2025-05-01" || sum.ValidTo != "2025-06-01" {
		t.Fatalf("validity = %s..%s", sum.ValidFrom, sum.ValidTo)
	}

	if _, ok, _ := s.YearSummary(ctx, 1999); ok {
		t.Fatalf("empty year should be not-found")
	}
}
```

- [ ] **Step 2: Run — expect FAIL** (`s.YearSummary undefined`)

Run: `cd tramerli-backend && go test ./internal/db/ -run TestYearSummary -v`

- [ ] **Step 3: Implement `YearSummary` in `internal/db/store.go`**

Append:
```go
// YearSummary aggregates the latest-period TSB values for a model year: value
// range, brand/model counts, and the validity window. Not-found (ok=false) when
// the year has no rows at the latest period.
func (s *Store) YearSummary(ctx context.Context, year int) (YearSummary, bool, error) {
	period, ok, err := s.latestPricePeriod(ctx)
	if err != nil || !ok {
		return YearSummary{}, false, err
	}
	var out YearSummary
	var from, to *time.Time
	err = s.pool.QueryRow(ctx,
		`SELECT COALESCE(MIN(price),0), COALESCE(MAX(price),0),
		        COUNT(DISTINCT brand_code), COUNT(*),
		        MIN(valid_from), MIN(valid_to)
		 FROM insurance_prices WHERE year = $1 AND period = $2`,
		year, period,
	).Scan(&out.MinPrice, &out.MaxPrice, &out.BrandCount, &out.ModelCount, &from, &to)
	if err != nil {
		return YearSummary{}, false, err
	}
	if out.ModelCount == 0 {
		return YearSummary{}, false, nil
	}
	if from != nil {
		out.ValidFrom = from.Format("2006-01-02")
	}
	if to != nil {
		out.ValidTo = to.Format("2006-01-02")
	}
	return out, true, nil
}
```
(`YearSummary` struct: add the struct definition shown in Interfaces above near the other response structs.)

- [ ] **Step 4: Run — expect PASS**

Run: `cd tramerli-backend && go test ./internal/db/ -run TestYearSummary -v`

- [ ] **Step 5: Add the summary cache + handler**

In `internal/api/handlers.go`: add `YearSummary(ctx context.Context, year int) (db.YearSummary, bool, error)` to the `Querier` interface; register `mux.HandleFunc("GET /catalog/{year}/summary", h.catalogYearSummary)` (literal `summary` outranks `{brand}`); add to the `handlers` struct (next to searchCache):
```go
	summaryMu    sync.Mutex
	summaryCache map[string]summaryCacheEntry
```
and in `NewRouter` init: `summaryCache: map[string]summaryCacheEntry{}`.

Create `internal/api/summary.go`:
```go
package api

import (
	"net/http"
	"strconv"
	"time"
)

type summaryCacheEntry struct {
	data any
	at   time.Time
}

// cachedSummary caches a computed, unfiltered summary response per key with the
// same 24h TTL as the preset cache (deploy/restart also refreshes it).
func (h *handlers) cachedSummary(key string, compute func() (any, error)) (any, error) {
	h.summaryMu.Lock()
	e, ok := h.summaryCache[key]
	h.summaryMu.Unlock()
	if ok && time.Since(e.at) < presetCacheTTL {
		return e.data, nil
	}
	data, err := compute()
	if err != nil {
		return nil, err
	}
	h.summaryMu.Lock()
	h.summaryCache[key] = summaryCacheEntry{data: data, at: time.Now()}
	h.summaryMu.Unlock()
	return data, nil
}

// GET /catalog/{year}/summary — value range + counts for a model year, or null.
func (h *handlers) catalogYearSummary(w http.ResponseWriter, r *http.Request) {
	year, err := strconv.Atoi(r.PathValue("year"))
	if err != nil {
		http.Error(w, "invalid year", http.StatusBadRequest)
		return
	}
	data, err := h.cachedSummary("ysum:"+strconv.Itoa(year), func() (any, error) {
		s, ok, err := h.q.YearSummary(r.Context(), year)
		if err != nil || !ok {
			return nil, err // ok=false → cache nil → JSON null
		}
		return s, nil
	})
	writeJSONOrErr(w, data, err)
}
```

- [ ] **Step 6: Add `YearSummary` to `fakeStore` + handler test**

In `internal/api/handlers_test.go`, add:
```go
func (fakeStore) YearSummary(context.Context, int) (db.YearSummary, bool, error) {
	return db.YearSummary{MinPrice: 500000, MaxPrice: 3000000, BrandCount: 1, ModelCount: 1,
		ValidFrom: "2026-06-01", ValidTo: "2026-07-01"}, true, nil
}
```
Create `internal/api/summary_test.go`:
```go
package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCatalogYearSummary(t *testing.T) {
	r := NewRouter(fakeStore{})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/catalog/2020/summary", nil))
	if w.Code != 200 {
		t.Fatalf("status %d body %s", w.Code, w.Body.String())
	}
	var got struct {
		MinPrice   int64 `json:"min_price"`
		MaxPrice   int64 `json:"max_price"`
		ModelCount int   `json:"model_count"`
	}
	if err := json.NewDecoder(w.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if got.MinPrice != 500000 || got.MaxPrice != 3000000 || got.ModelCount != 1 {
		t.Fatalf("summary = %+v", got)
	}
}
```

- [ ] **Step 7: Run — expect PASS** (whole api package compiles + tests green)

Run: `cd tramerli-backend && go test ./internal/api/ ./internal/db/ -run 'Summary|CatalogYearSummary' -v` then `go build ./...` and `gofmt -l internal/`.

- [ ] **Step 8: Commit**
```bash
cd tramerli-backend
git add internal/db/store.go internal/db/summary_test.go internal/api/summary.go internal/api/handlers.go internal/api/handlers_test.go internal/api/summary_test.go
git commit -m "feat(catalog): GET /catalog/{year}/summary (value range + counts, cached)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: `BrandModelsWithPrice` + `GET /catalog/{year}/{brand}/summary`

**Files:**
- Modify: `tramerli-backend/internal/db/store.go`
- Modify: `tramerli-backend/internal/api/summary.go`, `handlers.go` (Querier + route), `handlers_test.go` (fakeStore)
- Test: `tramerli-backend/internal/db/summary_test.go`, `tramerli-backend/internal/api/summary_test.go`

**Interfaces:**
- Consumes: `slugMaps`, `modelCode/modelName`, `brandCode/brandName`, `slugItem`, `cachedSummary` (Task 1).
- Produces:
```go
// store.go
type ModelPrice struct {
	Code  int    `json:"code"`
	Name  string `json:"name"`
	Price int64  `json:"price"`
}
func (s *Store) BrandModelsWithPrice(ctx context.Context, year, brandCode int) (rows []ModelPrice, validFrom, validTo string, err error)
// handlers.go: Querier += BrandModelsWithPrice; route GET /catalog/{year}/{brand}/summary
// JSON response: { "models": [{code,name,slug,price}], "valid_from", "valid_to" }
```

- [ ] **Step 1: Write the failing store test** — append to `internal/db/summary_test.go`:
```go
func TestBrandModelsWithPrice(t *testing.T) {
	s := newTestStore(t)
	seedSearch(t, s)
	ctx := context.Background()

	rows, from, to, err := s.BrandModelsWithPrice(ctx, 2021, 10) // brand AAA
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 1 || rows[0].Name != "M1" || rows[0].Price != 1500000 {
		t.Fatalf("rows = %+v", rows)
	}
	if from != "2025-05-01" || to != "2025-06-01" {
		t.Fatalf("validity = %s..%s", from, to)
	}
}
```

- [ ] **Step 2: Run — expect FAIL**

Run: `cd tramerli-backend && go test ./internal/db/ -run TestBrandModelsWithPrice -v`

- [ ] **Step 3: Implement `BrandModelsWithPrice`** — append to `store.go`:
```go
// BrandModelsWithPrice lists a brand's models for a year with their latest-period
// price, ordered by name; validFrom/validTo describe that period's window.
func (s *Store) BrandModelsWithPrice(ctx context.Context, year, brandCode int) ([]ModelPrice, string, string, error) {
	period, ok, err := s.latestPricePeriod(ctx)
	if err != nil || !ok {
		return nil, "", "", err
	}
	rows, err := s.pool.Query(ctx,
		`SELECT m.code, m.name, ip.price, ip.valid_from, ip.valid_to
		 FROM models m
		 JOIN insurance_prices ip
		   ON ip.brand_code = m.brand_code AND ip.model_code = m.code
		  AND ip.year = $1 AND ip.period = $3
		 WHERE m.brand_code = $2
		 ORDER BY m.name`, year, brandCode, period)
	if err != nil {
		return nil, "", "", err
	}
	defer rows.Close()
	var out []ModelPrice
	var from, to string
	for rows.Next() {
		var mp ModelPrice
		var vf, vt time.Time
		if err := rows.Scan(&mp.Code, &mp.Name, &mp.Price, &vf, &vt); err != nil {
			return nil, "", "", err
		}
		from, to = vf.Format("2006-01-02"), vt.Format("2006-01-02")
		out = append(out, mp)
	}
	return out, from, to, rows.Err()
}
```
(`ModelPrice` struct: add near the other db types.)

- [ ] **Step 4: Run — expect PASS**

Run: `cd tramerli-backend && go test ./internal/db/ -run TestBrandModelsWithPrice -v`

- [ ] **Step 5: Add the handler + route + Querier + fakeStore**

`handlers.go`: `Querier` += `BrandModelsWithPrice(ctx context.Context, year, brandCode int) ([]db.ModelPrice, string, string, error)`; register `mux.HandleFunc("GET /catalog/{year}/{brand}/summary", h.catalogBrandSummary)` (literal `summary` outranks `{model}`).

Append to `internal/api/summary.go`:
```go
import (
	// add to the existing import block:
	"tramerli-backend/internal/db"
)

type brandModelResp struct {
	Code  int    `json:"code"`
	Name  string `json:"name"`
	Slug  string `json:"slug"`
	Price int64  `json:"price"`
}
type brandSummaryResp struct {
	Models    []brandModelResp `json:"models"`
	ValidFrom string           `json:"valid_from"`
	ValidTo   string           `json:"valid_to"`
}

// GET /catalog/{year}/{brand}/summary — brand's models with current price + slug.
func (h *handlers) catalogBrandSummary(w http.ResponseWriter, r *http.Request) {
	year, err := strconv.Atoi(r.PathValue("year"))
	if err != nil {
		http.Error(w, "invalid year", http.StatusBadRequest)
		return
	}
	brandSlug := r.PathValue("brand")
	data, err := h.cachedSummary("bsum:"+strconv.Itoa(year)+":"+brandSlug, func() (any, error) {
		brands, err := h.q.ListBrands(r.Context(), year)
		if err != nil {
			return nil, err
		}
		_, brandBySlug := slugMaps(brands, brandCode, brandName)
		bCode, ok := brandBySlug[brandSlug]
		if !ok {
			return nil, nil // unknown brand → null
		}
		models, from, to, err := h.q.BrandModelsWithPrice(r.Context(), year, bCode)
		if err != nil {
			return nil, err
		}
		mDb := make([]db.Model, len(models))
		for i, m := range models {
			mDb[i] = db.Model{Code: m.Code, Name: m.Name}
		}
		slugByCode, _ := slugMaps(mDb, modelCode, modelName)
		out := brandSummaryResp{ValidFrom: from, ValidTo: to, Models: make([]brandModelResp, 0, len(models))}
		for _, m := range models {
			slug := slugByCode[m.Code]
			if slug == "" {
				continue
			}
			out.Models = append(out.Models, brandModelResp{Code: m.Code, Name: m.Name, Slug: slug, Price: m.Price})
		}
		return out, nil
	})
	writeJSONOrErr(w, data, err)
}
```
`handlers_test.go` fakeStore += :
```go
func (fakeStore) BrandModelsWithPrice(context.Context, int, int) ([]db.ModelPrice, string, string, error) {
	return []db.ModelPrice{{Code: 143, Name: "147", Price: 2000000}}, "2026-06-01", "2026-07-01", nil
}
```

- [ ] **Step 6: Handler test** — append to `internal/api/summary_test.go`:
```go
func TestCatalogBrandSummary(t *testing.T) {
	r := NewRouter(fakeStore{})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/catalog/2020/alfa/summary", nil))
	if w.Code != 200 {
		t.Fatalf("status %d body %s", w.Code, w.Body.String())
	}
	var got struct {
		Models []struct {
			Slug  string `json:"slug"`
			Price int64  `json:"price"`
		} `json:"models"`
	}
	if err := json.NewDecoder(w.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	// fakeStore.ListBrands → ALFA(3) slug "alfa"; model 147 slug "147"
	if len(got.Models) != 1 || got.Models[0].Slug != "147" || got.Models[0].Price != 2000000 {
		t.Fatalf("resp = %+v", got)
	}
}
```

- [ ] **Step 7: Run — expect PASS** (`go test ./internal/api/ ./internal/db/`), then `go build ./...`, `gofmt -l internal/`.

- [ ] **Step 8: Commit**
```bash
cd tramerli-backend
git add internal/db/store.go internal/db/summary_test.go internal/api/summary.go internal/api/handlers.go internal/api/handlers_test.go internal/api/summary_test.go
git commit -m "feat(catalog): GET /catalog/{year}/{brand}/summary (priced models + slug)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Backend gate

- [ ] **Step 1:** `cd tramerli-backend && go build ./... && go vet ./... && go test ./...` — all green (incl. testcontainers). Fix any failure before proceeding.
- [ ] **Step 2:** `gofmt -l internal/ cmd/` prints nothing.
- [ ] (No commit unless a fix was needed.) **Backend must be deployed before the frontend goes live.**

---

## PART B — Frontend (`tramerli-frontend`)

### Task 4: catalog clients + `HubModelList` component

**Files:**
- Modify: `tramerli-frontend/lib/catalog.ts`
- Create: `tramerli-frontend/components/HubModelList.tsx`, `components/HubModelList.test.tsx`

**Interfaces — Produces:**
```ts
// lib/catalog.ts
export type YearSummary = { min_price: number; max_price: number; brand_count: number; model_count: number; valid_from: string; valid_to: string };
export type BrandModel = { code: number; name: string; slug: string; price: number };
export type BrandSummary = { models: BrandModel[]; valid_from: string; valid_to: string };
export function getYearSummary(year: number): Promise<YearSummary | null>;
export function getBrandSummary(year: number, brandSlug: string): Promise<BrandSummary | null>;
// components/HubModelList.tsx
export function HubModelList(props: { year: number; brandSlug: string; models: BrandModel[] }): JSX.Element;
```

- [ ] **Step 1: Add clients to `lib/catalog.ts`** (append; reuse the private `get<T>`):
```ts
export type YearSummary = {
  min_price: number;
  max_price: number;
  brand_count: number;
  model_count: number;
  valid_from: string;
  valid_to: string;
};
export type BrandModel = { code: number; name: string; slug: string; price: number };
export type BrandSummary = { models: BrandModel[]; valid_from: string; valid_to: string };

export async function getYearSummary(year: number): Promise<YearSummary | null> {
  return get<YearSummary>(`/catalog/${year}/summary`);
}
export async function getBrandSummary(year: number, brandSlug: string): Promise<BrandSummary | null> {
  return get<BrandSummary>(`/catalog/${year}/${brandSlug}/summary`);
}
```

- [ ] **Step 2: Write the failing component test**

`tramerli-frontend/components/HubModelList.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { HubModelList } from "@/components/HubModelList";
import type { BrandModel } from "@/lib/catalog";

const models: BrandModel[] = [
  { code: 1, name: "Corolla", slug: "corolla", price: 1290000 },
  { code: 2, name: "Yaris", slug: "yaris", price: 850000 },
];

describe("HubModelList", () => {
  it("links each model to its leaf and shows its price", () => {
    render(<HubModelList year={2020} brandSlug="toyota" models={models} />);
    const link = screen.getByRole("link", { name: /Corolla/ });
    expect(link).toHaveAttribute("href", "/hesapla/2020/toyota/corolla");
    expect(screen.getByText(/1\.290\.000/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Run — expect FAIL** (`npx vitest run components/HubModelList.test.tsx`)

- [ ] **Step 4: Create the component**

`tramerli-frontend/components/HubModelList.tsx`:
```tsx
import Link from "next/link";
import type { BrandModel } from "@/lib/catalog";
import { formatCurrency } from "@/lib/format";

export function HubModelList({
  year,
  brandSlug,
  models,
}: {
  year: number;
  brandSlug: string;
  models: BrandModel[];
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <ol>
        {models.map((m) => (
          <li key={m.slug}>
            <Link
              href={`/hesapla/${year}/${brandSlug}/${m.slug}`}
              prefetch={false}
              className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
            >
              <span className="font-medium text-foreground">{m.name}</span>
              <span className="font-semibold tabular-nums text-foreground">
                {formatCurrency(m.price)}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
```

- [ ] **Step 5: Run — expect PASS**

- [ ] **Step 6: Commit**
```bash
cd tramerli-frontend
git add lib/catalog.ts components/HubModelList.tsx components/HubModelList.test.tsx
git commit -m "feat(hub): summary catalog clients + HubModelList (priced model rows)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Year hub enrichment (`/hesapla/[year]`)

**Files:**
- Modify: `tramerli-frontend/app/hesapla/[year]/page.tsx`

**Interfaces — Consumes:** `getYearSummary` (Task 4), `formatCurrency`, `formatMonthYear` (`lib/format.ts`), existing `Breadcrumbs`, `getCatalogBrands`.

- [ ] **Step 1: Enrich the page.** Replace the current `return (...)` body of `app/hesapla/[year]/page.tsx` so it fetches the summary and renders stat box + intro + brand grid (kept) + `/bul` cross-links + about. Fetch alongside brands:
```tsx
import { getCatalogBrands, getYearSummary } from "@/lib/catalog";
import { formatCurrency, formatMonthYear } from "@/lib/format";
// ...existing imports (notFound, Metadata, Link, Breadcrumbs, SITE_NAME)...

export default async function Page({ params }: { params: Params }) {
  const { year } = await params;
  const [brands, summary] = await Promise.all([
    getCatalogBrands(Number(year)),
    getYearSummary(Number(year)),
  ]);
  if (!brands || brands.length === 0) notFound();

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: year, href: `/hesapla/${year}` },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {year} Model Araçların Güncel Piyasa Değeri
        </h1>
        <p className="text-sm text-muted-foreground">
          Marka seçerek modelleri ve güncel piyasa değerlerini görüntüleyin.
        </p>
      </header>

      {summary && (
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {year} model · TSB kasko değer aralığı
          </p>
          <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
            {formatCurrency(summary.min_price)}
            <span className="mx-1.5 font-medium text-muted-foreground">—</span>
            {formatCurrency(summary.max_price)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {summary.brand_count} marka · {summary.model_count} model ·{" "}
            <span className="font-medium text-secondary-foreground">
              {formatMonthYear(summary.valid_from)} dönemi
            </span>
          </p>
        </div>
      )}

      <p className="text-[15px] leading-relaxed text-muted-foreground">
        {year} model araçların güncel TSB kasko referans değerlerini marka bazında inceleyin. Bir
        marka seçin; modelleri ve tramer etkili güncel değerlerini saniyeler içinde görün — ücretsiz,
        kayıt yok.
      </p>

      <section aria-label="Markalar" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Markalar</h2>
        <ul className="flex flex-wrap gap-2">
          {brands.map((brand) => (
            <li key={brand.slug}>
              <Link
                href={`/hesapla/${year}/${brand.slug}`}
                prefetch={false}
                className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                {brand.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Değere göre keşfet" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Değere göre keşfet</h2>
        <ul className="flex flex-wrap gap-2">
          <li><Link href="/bul/reel-degerini-koruyan-araclar" prefetch={false} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">Değerini en iyi koruyan araçlar</Link></li>
          <li><Link href="/bul/en-yuksek-degerli-araclar" prefetch={false} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">En yüksek değerli araçlar</Link></li>
          <li><Link href="/bul/en-dusuk-degerli-araclar" prefetch={false} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">En düşük değerli araçlar</Link></li>
        </ul>
      </section>
    </main>
  );
}
```
Keep the existing `dynamic`, `Params`, `generateMetadata` unchanged.

- [ ] **Step 2: Run tests + build**

Run: `cd tramerli-frontend && npx vitest run && npm run build` — all pass; `/hesapla/[year]` compiles.

- [ ] **Step 3: Commit**
```bash
cd tramerli-frontend
git add "app/hesapla/[year]/page.tsx"
git commit -m "feat(hub): enrich year hub — stat box, intro, /bul cross-links

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Brand hub enrichment (`/hesapla/[year]/[brand]`)

**Files:**
- Modify: `tramerli-frontend/app/hesapla/[year]/[brand]/page.tsx`

**Interfaces — Consumes:** `getBrandSummary` (Task 4), `HubModelList` (Task 4), `formatCurrency`, `formatMonthYear`, `JsonLd`, `SITE_URL`, existing `getCatalogBrands`, `Breadcrumbs`.

- [ ] **Step 1: Enrich the page.** Fetch brands (for the H1 name + slug resolution) and the brand summary; redirect if no models; render stat box + intro + `HubModelList` + `ItemList` JSON-LD + cross-links.
```tsx
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getCatalogBrands, getBrandSummary } from "@/lib/catalog";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HubModelList } from "@/components/HubModelList";
import { JsonLd } from "@/components/JsonLd";
import { formatCurrency, formatMonthYear } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";

export const dynamic = "force-dynamic";
type Params = Promise<{ year: string; brand: string }>;

// generateMetadata: unchanged from current file.

export default async function Page({ params }: { params: Params }) {
  const { year, brand } = await params;
  const [brands, summary] = await Promise.all([
    getCatalogBrands(Number(year)),
    getBrandSummary(Number(year), brand),
  ]);
  const brandItem = brands.find((b) => b.slug === brand);
  if (!brandItem || !summary || summary.models.length === 0) {
    redirect(`/hesapla/${year}`);
  }

  const prices = summary.models.map((m) => m.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const cheapest = summary.models.find((m) => m.price === min)!;
  const priciest = summary.models.find((m) => m.price === max)!;

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${year} ${brandItem.name} modelleri`,
    numberOfItems: summary.models.length,
    itemListElement: summary.models.map((m, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/hesapla/${year}/${brand}/${m.slug}`,
      name: `${year} ${brandItem.name} ${m.name}`,
    })),
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <JsonLd data={itemListJsonLd} />
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: year, href: `/hesapla/${year}` },
          { name: brandItem.name, href: `/hesapla/${year}/${brand}` },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {year} {brandItem.name} Modelleri ve Güncel Piyasa Değerleri
        </h1>
        <p className="text-sm text-muted-foreground">
          Model seçerek güncel piyasa değerini ve tramer etkisini hesaplayın.
        </p>
      </header>

      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {year} {brandItem.name} · TSB kasko değer aralığı
        </p>
        <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
          {formatCurrency(min)}
          <span className="mx-1.5 font-medium text-muted-foreground">—</span>
          {formatCurrency(max)}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {summary.models.length} model · en uygun:{" "}
          <span className="font-medium text-secondary-foreground">{cheapest.name}</span> · en yüksek:{" "}
          <span className="font-medium text-secondary-foreground">{priciest.name}</span> ·{" "}
          <span className="font-medium text-secondary-foreground">{formatMonthYear(summary.valid_from)} dönemi</span>
        </p>
      </div>

      <p className="text-[15px] leading-relaxed text-muted-foreground">
        {year} model {brandItem.name} araçlarının güncel TSB kasko değerleri aşağıda. Bir model seçip
        tramer kaydınızı girerek tramer etkili güncel piyasa değerini ve değerin aylara göre seyrini
        görebilirsiniz.
      </p>

      <section aria-label="Modeller" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Modeller — güncel değer</h2>
        <HubModelList year={Number(year)} brandSlug={brand} models={summary.models} />
      </section>

      <section aria-label="Değere göre keşfet" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Değere göre keşfet</h2>
        <ul className="flex flex-wrap gap-2">
          <li><Link href="/bul/reel-degerini-koruyan-araclar" prefetch={false} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">Değerini en iyi koruyan araçlar</Link></li>
          <li><Link href="/bul/en-yuksek-degerli-araclar" prefetch={false} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">En yüksek değerli araçlar</Link></li>
        </ul>
      </section>
    </main>
  );
}
```
(`generateMetadata` block: leave exactly as in the current file.)

- [ ] **Step 2: Run tests + build**

Run: `cd tramerli-frontend && npx vitest run && npm run build`.

- [ ] **Step 3: Commit**
```bash
cd tramerli-frontend
git add "app/hesapla/[year]/[brand]/page.tsx"
git commit -m "feat(hub): enrich brand hub — stat box, priced model list, ItemList

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: `BrowseByYear` homepage entry block

**Files:**
- Create: `tramerli-frontend/components/BrowseByYear.tsx`, `components/BrowseByYear.test.tsx`
- Modify: `tramerli-frontend/app/page.tsx` (mount below the hero/form)

**Interfaces — Consumes:** `getCatalogYears`, `getCatalogBrands` (`lib/catalog.ts`).
**Produces:** `export async function BrowseByYear(): Promise<JSX.Element>` (server component; the "Tümünü gör" toggle is a small nested client component).

- [ ] **Step 1: Write the failing test**

`tramerli-frontend/components/BrowseByYear.test.tsx` (test the client brand-toggle piece directly to avoid async-server-fetch mocking):
```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { BrandChips } from "@/components/BrowseByYear";

const brands = Array.from({ length: 20 }, (_, i) => ({
  code: i,
  name: `Marka${i}`,
  slug: `marka-${i}`,
}));

describe("BrowseByYear / BrandChips", () => {
  it("renders all brand links (crawlable) with a 'Tümünü gör' toggle when > 12", () => {
    render(<BrandChips year={2026} brands={brands} />);
    // all 20 present in the DOM (collapsed ones are display:none, so query hidden too)
    expect(screen.getAllByRole("link", { hidden: true })).toHaveLength(20);
    expect(screen.getByRole("link", { name: "Marka0" })).toHaveAttribute("href", "/hesapla/2026/marka-0");
    expect(screen.getByRole("button", { name: /Tümünü gör/ })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

Run: `cd tramerli-frontend && npx vitest run components/BrowseByYear.test.tsx`

- [ ] **Step 3: Create the component**

`tramerli-frontend/components/BrowseByYear.tsx`:
```tsx
import Link from "next/link";
import { getCatalogYears, getCatalogBrands, type CatalogItem } from "@/lib/catalog";
import { BrandChips } from "./BrowseByYear.client";

export async function BrowseByYear() {
  const years = await getCatalogYears().catch(() => []);
  if (years.length === 0) return null;
  const latest = Math.max(...years);
  const brands = await getCatalogBrands(latest).catch(() => []);

  return (
    <section aria-label="Yıla göz at" className="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6">
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Yıla göz at</h2>
        <ul className="flex flex-wrap gap-2">
          {years
            .slice()
            .sort((a, b) => b - a)
            .map((y) => (
              <li key={y}>
                <Link
                  href={`/hesapla/${y}`}
                  className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  {y}
                </Link>
              </li>
            ))}
        </ul>
      </div>
      {brands.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">Markalar</h2>
          <BrandChips year={latest} brands={brands} />
        </div>
      )}
    </section>
  );
}

export { BrandChips } from "./BrowseByYear.client";
export type { CatalogItem };
```

`tramerli-frontend/components/BrowseByYear.client.tsx`:
```tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import type { CatalogItem } from "@/lib/catalog";

const INITIAL = 12;

export function BrandChips({ year, brands }: { year: number; brands: CatalogItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const hidden = brands.length - INITIAL;
  return (
    <ul className="flex flex-wrap gap-2">
      {brands.map((b, i) => (
        <li key={b.slug} className={!expanded && i >= INITIAL ? "hidden" : undefined}>
          <Link
            href={`/hesapla/${year}/${b.slug}`}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            {b.name}
          </Link>
        </li>
      ))}
      {hidden > 0 && !expanded && (
        <li>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold text-gold-deep transition-colors hover:bg-muted"
          >
            Tümünü gör ({hidden}) →
          </button>
        </li>
      )}
    </ul>
  );
}
```
(The test imports `BrandChips` from `@/components/BrowseByYear`, which re-exports it from `./BrowseByYear.client`.)

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Mount on the landing page.** In `app/page.tsx`, import and render `<BrowseByYear />` BELOW the existing hero/form content (answer-first). Read the file first to place it after the main landing sections (before any footer/closing CTA if that reads better). Example (adapt to the actual JSX):
```tsx
import { BrowseByYear } from "@/components/BrowseByYear";
// ...inside the returned tree, after the hero/form + trust/why sections:
<BrowseByYear />
```

- [ ] **Step 6: Run tests + build**

Run: `cd tramerli-frontend && npx vitest run && npm run build`.

- [ ] **Step 7: Commit**
```bash
cd tramerli-frontend
git add components/BrowseByYear.tsx components/BrowseByYear.client.tsx components/BrowseByYear.test.tsx app/page.tsx
git commit -m "feat(hub): homepage BrowseByYear entry (all years + brands, Tümünü gör)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 8: Frontend gate

- [ ] **Step 1:** `cd tramerli-frontend && npx vitest run && npm run build` — all tests pass; build succeeds; `/hesapla/[year]`, `/hesapla/[year]/[brand]`, and `/` compile.
- [ ] (No commit unless a fix was needed.)

---

## Self-Review

- **Spec coverage:** year-summary endpoint (Task 1) ✓; brand-summary endpoint w/ priced models + slugs (Task 2) ✓; in-memory cache + 24h TTL (Task 1, reused Task 2) ✓; year hub stat box + intro + cross-links (Task 5) ✓; brand hub stat box + priced list + ItemList + cross-links (Task 6) ✓; homepage all-years + all-brands + "Tümünü gör" (Task 7) ✓; sitemap already covers hubs (no task, noted) ✓; hub not-found → hide stat box / redirect (Tasks 5–6) ✓.
- **Placeholder scan:** none — full code per step. (Task 7 Step 5 references `app/page.tsx`'s existing tree; the implementer must place `<BrowseByYear />` after reading the file — this is a mount point, not a placeholder.)
- **Type consistency:** `YearSummary`/`ModelPrice` (db) ↔ `YearSummary`/`BrandModel`/`BrandSummary` (ts) field names match the JSON tags; `cachedSummary` (Task 1) reused in Task 2; `BrandChips` exported from `BrowseByYear` and consumed by its test.

## Notes

- Build/deploy the **backend** (Tasks 1–3) before the frontend (Tasks 4–8) — the hubs call the new endpoints; until deployed the stat boxes just hide (year hub) or the brand hub redirects.
- "Tümünü gör" reveals pre-rendered (crawlable) brand links; only the collapse is client-side.
