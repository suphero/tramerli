# tramerli-frontend

Mobile-first Next.js (App Router) UI for the Kaskom tramer valuation app. The browser
calls the `tramerli-backend` HTTP API directly.

## Development

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev      # http://localhost:3000 (backend must be running on :8080)
```

Environment variables (all `NEXT_PUBLIC_*` are inlined at build time, see `.env.example`):

- `NEXT_PUBLIC_API_URL` — backend the browser calls directly.
- `NEXT_PUBLIC_GA_ID` — Google Analytics 4 measurement ID (e.g. `G-XXXXXXXXXX`). GA only loads when this is set.

## Test

```bash
npm test         # Vitest + React Testing Library
```

## Build / Docker

Built and run together with the backend from the `tramerli/` container root:

```bash
docker compose up -d --build frontend
```

`NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_GA_ID` are inlined at build time (the browser makes the
API calls / loads GA), passed as build args from `docker-compose.yml`.

## Structure

- `app/page.tsx` — landing page (`/`)
- `app/hesapla/page.tsx` — calculator (`/hesapla`)
- `components/VehicleSelect.tsx` — cascading brand → model → year (native selects)
- `components/TramerRows.tsx` — dynamic tramer rows (month + year + amount)
- `components/ResultCard.tsx` — result display
- `lib/api.ts` — typed backend client; `lib/format.ts` — tr-TR currency/percent
