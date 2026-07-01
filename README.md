# tramerli-frontend

Mobile-first Next.js (App Router) UI for the Kaskom tramer valuation app. The browser client
(`lib/api.ts`) calls same-origin `/api` route handlers; server components and `lib/catalog.ts`
read Cloudflare D1 directly via the `DB` binding — no separate backend HTTP call.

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
```

## Build / Docker

`NEXT_PUBLIC_GA_ID` is inlined at build time (the browser loads GA when set).

## Structure

- `app/page.tsx` — landing page (`/`)
- `app/hesapla/page.tsx` — calculator (`/hesapla`)
- `components/VehicleSelect.tsx` — cascading brand → model → year (native selects)
- `components/TramerRows.tsx` — dynamic tramer rows (month + year + amount)
- `components/ResultCard.tsx` — result display
- `lib/api.ts` — same-origin `/api` client; `lib/catalog.ts` — server-side D1 client;
  `lib/format.ts` — tr-TR currency/percent
