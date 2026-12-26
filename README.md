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

The Worker can answer two routes from the Blood WASM module instead of Next. The variable `BLOOD_ROUTES`
in `wrangler.jsonc` lists them, comma-separated:

- `leaf` — the vehicle page, `/hesapla/[year]/[brand]/[model]`
- `calculate` — `POST /api/calculate`

Empty means Next answers everything. To roll back, empty the value and deploy again.

Both routes also exist in React/TypeScript. A change to the vehicle page, the header, the footer or the
calculation must be made in `blood/` too; `npm run check` fails if one side is forgotten.

## Caching

Pages are cached at Cloudflare (Next pages 3 hours, Blood pages 6 hours, 404s 1 minute;
`worker/cache-policy.ts`). A deploy clears this cache. Next pages also use a 3-hour query cache
(`lib/cache.ts`) that a deploy does not clear: bump `KEY_VERSION` there if it holds wrong values. New data
is visible after 6 hours at the latest.

## Structure

- `app/page.tsx` — landing page (`/`)
- `app/hesapla/page.tsx` — calculator (`/hesapla`)
- `components/VehicleSelect.tsx` — cascading brand → model → year (native selects)
- `components/TramerRows.tsx` — dynamic tramer rows (month + year + amount)
- `components/ResultCard.tsx` — result display
- `lib/api.ts` — same-origin `/api` client; `lib/catalog.ts` — server-side D1 client;
  `lib/format.ts` — tr-TR currency/percent
- `worker/` — Worker entry: chooses Blood or Next, sets the cache headers
- `blood/` — vehicle page and `/api/calculate` in Blood, compiled to WASM
- `islands/` — mounts the React calculator on Blood pages
