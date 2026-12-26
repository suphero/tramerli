# tramerli-frontend

Mobile-first Next.js (App Router) UI for the Kaskom tramer valuation app. The browser client
(`lib/api.ts`) calls same-origin `/api` route handlers; server components and `lib/catalog.ts`
read Cloudflare D1 directly via the `DB` binding — no separate backend HTTP call.

## Requirements

- Node.js 22 and npm
- For `npm run build`, `npm run check` and `npm run deploy`: Blood 0.0.23 (exactly this version), Clang 16+
  and `wasm-ld` (part of LLVM lld), all on `PATH`

## Development

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev      # http://localhost:3000
```

Environment variables (all `NEXT_PUBLIC_*` are inlined at build time, see `.env.example`):

- `NEXT_PUBLIC_GA_ID` — Google Analytics 4 measurement ID (e.g. `G-XXXXXXXXXX`). GA only loads when this is set.

## Test

```bash
npm test         # Vitest + React Testing Library
npm run check    # everything CI checks: lint, typecheck, Blood build, Vitest, Blood check/lint/test
```

## Build / Docker

```bash
npm run build    # Blood WASM, Next, OpenNext, islands
```

`NEXT_PUBLIC_GA_ID` is inlined at build time (the browser loads GA when set).

## Blood routes

The Worker can answer three routes from the Blood WASM module instead of Next. The variable `BLOOD_ROUTES`
in `wrangler.jsonc` lists them, comma-separated:

- `leaf` — the vehicle page, `/hesapla/[year]/[brand]/[model]`
- `brand` — the brand page, `/hesapla/[year]/[brand]`; so far only on in `wrangler.preview.jsonc`
- `calculate` — `POST /api/calculate`

Empty means Next answers everything.

To roll back:

1. `npx wrangler deployments list`, then `npx wrangler rollback <version-id>` with a version from before the
   routes were switched on. Nothing is built, so this works without Blood, and it is live as soon as it has
   reached Cloudflare's locations. The whole Worker goes back to that version: code, static files and `vars`,
   so also `BLOOD_ROUTES`. D1 stays as it is. Without a version ID, Wrangler takes the previous deployment,
   which may already have the routes on.
2. Empty `BLOOD_ROUTES` in `wrangler.jsonc` and push to `main`. The rollback does not change the repo, so
   without this step the next push switches Blood on again. This deploy does need the Blood toolchain.

These routes also exist in React/TypeScript. A change to the vehicle page, the brand page, the header, the
footer or the calculation must be made in `blood/` too; `npm run check` fails if one side is forgotten.

## Caching

Pages are cached at Cloudflare (Next pages 3 hours, Blood pages 6 hours, 404s 1 minute;
`worker/cache-policy.ts`). A deploy clears this cache. Next pages also use a 3-hour query cache
(`lib/cache.ts`) that a deploy does not clear: bump `KEY_VERSION` there if it holds wrong values. New data
is visible on pages after 6 hours at the latest. The share images of the `/bul` lists are stored for 6 hours
and drawn from the query cache, so they can lag up to 9 hours.

## Structure

- `app/page.tsx` — landing page (`/`)
- `app/hesapla/page.tsx` — calculator (`/hesapla`)
- `components/VehicleSelect.tsx` — cascading brand → model → year (native selects)
- `components/TramerRows.tsx` — dynamic tramer rows (month + year + amount)
- `components/ResultCard.tsx` — result display
- `lib/api.ts` — same-origin `/api` client; `lib/catalog.ts` — server-side D1 client;
  `lib/format.ts` — tr-TR currency/percent
- `worker/` — Worker entry: chooses Blood or Next, sets the cache headers
- `blood/` — vehicle page, brand page and `/api/calculate` in Blood, compiled to WASM
- `islands/` — mounts the React calculator and the depreciation chart on Blood pages
