# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

> The import above is load-bearing: this is **Next.js 16** with breaking changes vs. training data.
> Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.

## Overview

Mobile-first Next.js 16 (App Router) UI for **Tramerli**, a Turkish vehicle *kasko* valuation tool.
It renders a calculator, a vehicle "finder", programmatic per-vehicle pages, and SEO guides backed by
Cloudflare **D1** (read directly — the former Go `tramerli-backend` + Postgres are retired). Deployed
to **Cloudflare Workers via OpenNext**.

This repo lives in a non-git container folder (`tramerli/`) alongside its sibling **`tramerli-ingest/`**
(a standalone repo — the Cloudflare cron Worker that writes monthly TSB + EVDS data into the same D1).
`ROADMAP.md` holds the product/SEO strategy and the "what's built vs. planned" list — read it before
proposing new features.

## Commands

```bash
npm install
cp .env.example .env.local        # then fill in values
npm run dev                       # next dev on :3000 (uses local D1 via wrangler bindings)
npm test                          # Vitest + React Testing Library (jsdom)
npx vitest run lib/format.test.ts # a single test file
npx vitest -t "formats whole TRY"  # a single test by name
npm run lint                      # eslint (next core-web-vitals + typescript)
npm run build                     # next build THEN opennextjs-cloudflare build (the deploy artifact)
npm run preview                   # build + run the Worker locally via wrangler
npm run deploy                    # build + deploy to Cloudflare Workers
```

## Environment variables

Build-time, **inlined into the browser bundle** (never put secrets here):
- `NEXT_PUBLIC_GA_ID` — GA4 id; analytics only load when set.

Server-only (must NOT be `NEXT_PUBLIC_*`):
- `REVALIDATE_TOKEN` — auth for the `/api/revalidate` route.
- `SKIP_CLOUDFLARE_DEV=1` — skip `initOpenNextCloudflareForDev()` (workerd is glibc-only and can't
  run in the Alpine/musl compose dev container).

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

### Rendering & caching model (the crucial gotcha)

The Cloudflare deploy (`open-next.config.ts`) uses a **read-only static-assets incremental cache**.
It can serve pages *prerendered at build* but **cannot store runtime output**, so there is **no ISR**
here. Consequences, by route:

- **Static (prerendered at build):** `/rehber` and `/rehber/[slug]` (the latter via
  `generateStaticParams()` + `export const dynamicParams = false` — out-of-range slugs 404).
- **`force-dynamic` (read live from D1 on every request):** all data-driven routes —
  `/` (renders `BrowseByYear` from D1, so it must be dynamic — a static prerender has no request
  context for the `DB` binding), `/hesapla/[year]`, `/hesapla/[year]/[brand]`,
  `/hesapla/[year]/[brand]/[model]`, `/bul/[slug]`, and the dynamic sitemaps. These carry
  `export const dynamic = "force-dynamic"`. Data updates therefore appear immediately with no revalidation.
- **`/hesapla`** is a client component — a static shell that hydrates into the interactive calculator.

`app/api/revalidate/route.ts` (`revalidateTag`) exists but is dormant; it becomes useful only after
the planned upgrade to a durable R2 + D1 cache re-enables ISR (see the comment in `open-next.config.ts`).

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

## Deployment (OpenNext → Cloudflare Workers)

`npm run build` runs `next build` (`output: "standalone"`) then `opennextjs-cloudflare build`, which
emits `.open-next/worker.js` + `.open-next/assets/`. `wrangler.jsonc` wires it up: the Worker name
**must** stay `"tramerli"` (the `WORKER_SELF_REFERENCE` service binding depends on the exact match,
else deploy fails with 10143). `.next/`, `.open-next/`, `.wrangler/` are build output — do not edit.
`worker-configuration.d.ts` is generated by `wrangler types` (declares the `DB`/`ASSETS`/`IMAGES`/
`WORKER_SELF_REFERENCE` binding types for `getCloudflareContext().env`); regenerate it after changing
`wrangler.jsonc` bindings rather than hand-editing.
