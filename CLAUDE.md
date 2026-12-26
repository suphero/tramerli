# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

> The import above is load-bearing: this is **Next.js 16** with breaking changes vs. training data.
> Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.

## Overview

Mobile-first Next.js 16 (App Router) UI for **Tramerli**, a Turkish vehicle *kasko* valuation tool.
It renders a calculator, a vehicle "finder", programmatic per-vehicle pages, and SEO guides backed by
Cloudflare **D1** (read directly — the former Go `tramerli-backend` + Postgres are retired). Deployed
to **Cloudflare Workers via OpenNext**, behind our own entry (`worker/`) that sets the cache headers and
can answer the vehicle page, the brand page and `/api/calculate` from a **Blood** WASM module (`blood/`) instead of Next.

This repo lives in a non-git container folder (`tramerli/`) alongside its sibling **`tramerli-ingest/`**
(a standalone repo — the Cloudflare cron Worker that writes monthly TSB + EVDS data into the same D1).
`ROADMAP.md` holds the product/SEO strategy and the "what's built vs. planned" list — read it before
proposing new features.

## Commands

`npm run build`, `check` and `deploy` compile `blood/`, so they need **Blood 0.0.23** (exactly; pinned in
`blood/package.blood` and `.github/workflows/deploy.yml`), **Clang 16+** and **`wasm-ld`** (LLVM lld) on
PATH. `npm run dev` and `npm test` work without them.

```bash
npm install
cp .env.example .env.local        # then fill in values
npm run dev                       # next dev on :3000 (uses local D1 via wrangler bindings)
npm test                          # Vitest + React Testing Library (jsdom)
npx vitest run lib/format.test.ts # a single test file
npx vitest -t "formats whole TRY"  # a single test by name
npm run lint                      # eslint (next core-web-vitals + typescript)
npm run check                     # lint + typecheck + build:blood + Vitest + check:blood (the CI gate)
npm run build:blood               # blood/ -> blood/dist/tramerli.wasm
npm run check:blood               # blood check + lint + test
npm run build                     # build:blood, next build, OpenNext build, build:islands (the deploy artifact)
npm run preview                   # build + run the Worker locally via wrangler (BLOOD_ROUTES from wrangler.jsonc)
npx wrangler dev -c wrangler.preview.jsonc  # after a build: run it locally with the Blood routes on
npm run deploy                    # check + build + remote D1 migrations + deploy to Cloudflare Workers
```

## Environment variables

Build-time, **inlined into the browser bundle** (never put secrets here):
- `NEXT_PUBLIC_GA_ID` — GA4 id; analytics only load when set.

Server-only (must NOT be `NEXT_PUBLIC_*`):
- `REVALIDATE_TOKEN` — auth for the `/api/revalidate` route.
- `SKIP_CLOUDFLARE_DEV=1` — skip `initOpenNextCloudflareForDev()` (workerd is glibc-only and can't
  run in the Alpine/musl compose dev container).

Worker variable (`vars` in `wrangler.jsonc`, read on every request):
- `BLOOD_ROUTES` — which routes Blood answers, see "Blood" below.

There is no backend base-URL env var anymore: the browser client (`lib/api.ts`) calls same-origin
`/api` route handlers, and server components / `lib/catalog.ts` read Cloudflare **D1 directly**
via the `DB` binding (`getCloudflareContext().env.DB`).

## Architecture

### Two backend clients — pick by execution context

- **`lib/api.ts`** — the **browser** client. Calls same-origin `/api` route handlers (no backend
  base URL needed). Used by client components (calculator, finder pagination): `getYears`,
  `getBrands`, `getModels`, `calculate`, `getPriceHistory`.
- **`lib/catalog.ts`** — the **server** client. Reads Cloudflare **D1 directly** via `getDb()`
  (`lib/d1.ts`, wraps `getCloudflareContext().env.DB`) and `lib/catalog-service.ts` query
  functions — no HTTP hop. Used by server components and sitemaps for catalog data. Returns
  `null`/`[]` on not-found (callers degrade gracefully rather than throwing).

### Request path

`worker/index.ts` is the Worker entry; it only binds the build output. `worker/handler.ts` asks Blood first
when `worker/blood-routes.ts` says the route is switched on, otherwise (or when Blood declines) OpenNext,
and then writes the cache headers from `worker/cache-policy.ts`. `worker/track-db.ts` watches D1, so that a
page rendered after a failed query is not cached. `next dev` does not run any of this.

### Rendering & caching model (the crucial gotcha)

Next itself has **no ISR** here: `open-next.config.ts` uses a **read-only static-assets incremental cache**,
which serves pages *prerendered at build* but cannot store runtime output.

- **Static (prerendered at build):** `/rehber` and `/rehber/[slug]` (the latter via
  `generateStaticParams()` + `export const dynamicParams = false` — out-of-range slugs 404).
- **`force-dynamic`:** all data-driven routes — `/`, `/hesapla/[year]…`, `/bul`, `/bul/[slug]`,
  `/istatistikler/…`, the API routes and the dynamic sitemaps. They read D1 through the `DB` binding, which
  does not exist while prerendering.
- **`/hesapla`** is a client component — a static shell that hydrates into the interactive calculator.

Two cache layers sit around that, so a new month appears **within about an hour on Blood pages** and
**within 6 hours on Next pages** (`/bul` share images: 9), not immediately:

| Layer | Where | Lifetime | On deploy |
|---|---|---|---|
| Page cache (Workers Cache) | `worker/cache-policy.ts` | Next 3 h, Blood 30 days, 404 1 min; all emptied by the hourly cron when data changes | reset |
| Query cache (Cache API) | `cached()` in `lib/cache.ts`, Next only | 3 h | **survives** |

- Every response gets an explicit decision, because Cloudflare stores a response without cache headers for
  2 hours. Only the paths and query keys listed in `cache-policy.ts` are stored; add a new page there.
- The page cache key is path + query, without the host: a response must never depend on the host.
- **Blood pages live 30 days only because `worker/cache-purge.ts` empties the page cache.** It runs hourly
  (`triggers.crons`), keeps no state, and purges for 3 hours after: a new `source_files.imported_at`, the 2nd
  at 06:00 UTC (last month's exchange rate is final), the 11th at 00:00 UTC (`isPriceStale` badge) and New Year
  in Istanbul (`currentYear`); also every hour while `fx_index` is behind the newest price month, and at
  06:00 UTC while the newest import is less than 72 hours old (after the usual 05:24 import: the next two days).
  If a Blood page starts to read another table or to depend on the date in another way, add the event there first.
- **Do not call `ctx.cache.purge` in `scheduled`:** there it answers `success: true` and clears nothing (measured on
  the preview, 2026-12-26). The cron therefore sends a request over `WORKER_SELF_REFERENCE` to
  `https://cache-purge.internal/`, and the Worker's own `fetch` purges. Only that hostname opens the purge, because
  no public request can carry it: never add a route or domain for it, and do not switch to a header or a path.
- Between those moments the newest dollar point on a cached Blood page may lag the daily average slightly;
  this is accepted. So is this: a rate that arrives after the last of those 06:00 runs shows up at the next purge
  (2nd, 11th or import).
- Do not run `ANALYZE` or `PRAGMA optimize` on the D1: the order of models with equal names depends on the query
  plan, and production has no statistics tables today.
- Changes made in D1 by hand are not noticed. To empty the page cache by hand, deploy again
  (README.md, "Caching"); a purge from the Cloudflare dashboard or API does not reach Workers Cache.
- If the query cache holds wrong values, bump `KEY_VERSION` in `lib/cache.ts`; a deploy does not clear it.
- "Latest month" is the newest `source_files` row (`latestPricePeriod` in `lib/db.ts`, the same subquery in
  `blood/query.blood`), not `MAX(insurance_prices.period)`: ingest writes prices in parts and that row last.

`app/api/revalidate/route.ts` (`revalidateTag`) exists but is dormant; it becomes useful only with a durable
R2 + D1 incremental cache (see the comment in `open-next.config.ts`).

### Blood

`BLOOD_ROUTES` is a comma-separated list of the routes Blood answers: `leaf` (the vehicle page
`/hesapla/[year]/[brand]/[model]`, GET/HEAD), `brand` (the brand page `/hesapla/[year]/[brand]`, GET/HEAD)
and `calculate` (`POST /api/calculate`). Empty or missing means Next answers everything; unknown names are
ignored. Production value: `wrangler.jsonc`; preview: `wrangler.preview.jsonc`.

**Rollback**, in this order; a deploy needs the Blood toolchain from GitHub, the first step does not:

1. `npx wrangler rollback <version-id>` with a version from before Blood was switched on
   (`npx wrangler deployments list`). It builds nothing and is live as soon as it has reached Cloudflare's
   locations. A version includes its code, static files and `vars`, so `BLOOD_ROUTES` goes back too, and so
   does everything else deployed since; D1 does not. Without an ID it takes the previous deployment, which may
   already have Blood on.
2. Empty `BLOOD_ROUTES` in `wrangler.jsonc` and push. The rollback does not change the repo: until this is on
   `main`, the next push switches Blood on again.

`handle` in `blood/main.blood` is stateless: it returns either SQL to run plus a small state, or the response.
`worker/blood.ts` runs the SQL on D1 and calls it again with that state and only the newest results.
A page normally takes one round: the SQL guesses the brand and model code from the slug in the path, and Blood uses
that data only if the slug it assigns itself has the same code; otherwise it asks again with the right code. If Blood fails (`blood_trap`, `blood_loop` or
`blood_failed` in the logs), Next answers the same request; a D1 error is a 503, logged as `blood_d1`.

The vehicle page's `VehicleCalculator` and the brand page's `DepreciationChart` are React islands: `islands/main.tsx`
mounts them by their `data-island` name. Vite builds both into one file in `/_b/`, so a visitor downloads the chart
code once; `scripts/write-assets.mjs` writes the file names to `worker/generated/assets.json`.

**The vehicle page, the brand page and the calculation exist twice, in React/TS and in Blood. Change both.** These tests
fail when one side is forgotten:

| Changed | Test |
|---|---|
| Vehicle page and `app/hesapla/layout.tsx`: markup, metadata, viewport, JSON-LD | `worker/leaf.parity.test.tsx` |
| Brand page: markup, metadata, JSON-LD, page numbers | `worker/hub.parity.test.tsx` |
| Header, footer, `app/layout.tsx`, `lib/site.ts` | `scripts/blood-shell.test.ts`, then `blood test` |
| `/api/calculate` | `worker/calculate.parity.test.ts` |
| Headers in `next.config.ts` (Blood: `Reply.page` in `wire.blood`; the 503: `worker/blood.ts`) | all parity tests, `worker/blood.test.ts` |
| Formatting, slug, tramer or calculation rules in `lib/` | `scripts/blood-golden.test.ts`, then `blood test` |
| `lib/db.ts`: `listBrands`, `listModels`, `priceHistory`, `modelPricesByYear`, `fxAll` | `scripts/blood-query.test.ts`, then `blood test` |
| `lib/db.ts`: other queries of these pages (`priceAt`, `earliestPrice`, `currentPrice`, `modelYears`, `brandModelsWithPrice`, `brandPricesByYear`) | the parity test of the page; Blood gets the same data with different SQL, so only the cases in those tests are compared |
| SQL in `blood/query.blood` | the same tests; query plans: `worker/blood-queries.test.ts` |

**Share images:** `/api/og` draws a PNG and costs over 100 ms of CPU, so a vehicle page names it only when the link has
tramer records (`t`) or `SHARE_KEY` (`lib/share.ts`, added by the share button). All other vehicle and brand pages, and
the Product JSON-LD, use `/opengraph-image.png`, which `scripts/write-assets.mjs` publishes as a static file: Next would
run the Worker for every request. Do not put an `/api/og` address on pages that crawlers find by themselves.

The `scripts/blood-*.test.ts` files generate `blood/*golden_tests.blood`: refresh with
`npx vitest run <file> -u`, then fix the Blood code until `npm run check:blood` passes. The parity tests are
skipped locally when the WASM is older than `blood/`; `npm run check` builds it first.

### Route map (`app/`)

- `/` — landing (Hero + trust/how-it-works/why/FAQ/CTA, WebApplication + FAQPage JSON-LD).
- `/hesapla` — interactive calculator; `/hesapla/[year]/[brand][/model]` — programmatic hub/leaf
  pages (the big SEO bet), leaf renders `VehicleCalculator` with price history + Product JSON-LD.
- `/bul` + `/bul/[slug]` — vehicle "finder": 4 curated presets, D1-paginated 25 at a time.
- `/rehber` + `/rehber/[slug]` — SEO guides (content in `lib/guides.ts`, prerendered).
- `/sitemap.xml` (index) → `/sitemap-pages.xml` + `/hesapla/sitemap/[id].xml` yearly shards driven
  by real D1 years; `app/robots.ts`.

### `lib/` (domain logic lives here, not in components)

- `catalog.ts` / `api.ts` — the two clients above; also the shared TS types (`Vehicle`,
  `CalcResult`, `FinderRow`, `MonthPrice`, …).
- `format.ts` — all `tr-TR` formatting (currency `₺381.938`, percent `%25,6`, price-validity ranges,
  `isPriceStale` freshness flag). Everything user-facing is Turkish.
- `useTramerCalculation.ts` — the calculator hook. `presets.ts`/`guides.ts`/`faq.ts`/`site.ts` —
  static content/config. `analytics.ts` — GA event wrappers (no PII).

### Components & design system

Domain components (`VehicleSelect`, `TramerRows`, `VehicleCalculator`, `ResultCard`, `ValueChart`,
`FinderResults`, …) sit at `components/` top level; landing sections under `components/landing/`;
**shadcn/radix primitives under `components/ui/`**. Stack: **Tailwind CSS v4** (CSS-variable tokens
like `--gold`/`--navy` in `app/globals.css`), **shadcn** (`radix-nova` style, config in
`components.json`), `class-variance-authority`, `lucide-react` icons, `recharts` charts, and
`cn()` (clsx + tailwind-merge) in `lib/utils.ts`. Import alias `@/*` → project root.

Every `<Link>` states its `prefetch` (lint rule in `eslint.config.mjs`); use `prefetch={false}`. By default Next
prefetches every link in view, and each prefetch is a Worker request. Clicks stay soft navigations.
Exception: brand and vehicle pages (`/hesapla/{year}/{brand}[/{model}]`) are opened with a plain `<a>` or
`location.assign` (lint rule for literal paths). Blood has no RSC answer, so a soft navigation would request the page twice.

## Deployment (OpenNext → Cloudflare Workers)

A push to `main` deploys (`.github/workflows/deploy.yml`) in two jobs: `build` checks and builds, without any
secret, because it runs the Blood binary; `deploy` holds the Cloudflare token, takes the build output as an
artifact and must not install Blood, rebuild, or run code from that output. A new build output folder that the
deploy reads must be added to both jobs.

`npm run build` compiles Blood, runs `next build` (`output: "standalone"`), then `opennextjs-cloudflare build`
(emits `.open-next/worker.js` + `.open-next/assets/`), then the islands build, which must come last because
OpenNext recreates the assets folder. `wrangler.jsonc` wires it up with `worker/index.ts` as entry: the Worker name
**must** stay `"tramerli"` (the `WORKER_SELF_REFERENCE` service binding depends on the exact match,
else deploy fails with 10143). `.next/`, `.open-next/`, `.wrangler/`, `blood/dist/`, `worker/generated/` are build output — do not edit.
`public/_headers` sets the browser cache of static files (`/_b/*`, `/_next/static/*`).
`worker-configuration.d.ts` is generated by `wrangler types` (declares the `DB`/`ASSETS`/`IMAGES`/
`WORKER_SELF_REFERENCE` binding types for `getCloudflareContext().env`); regenerate it after changing
`wrangler.jsonc` bindings or `vars` rather than hand-editing, and with `.env.local` in place: without it
`NEXT_PUBLIC_GA_ID` drops out of `Env` and typecheck fails.
