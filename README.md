# tramerli-frontend

Mobile-first Next.js (App Router) UI for the Kaskom tramer valuation app. The browser
calls the `tramerli-backend` HTTP API directly.

## Develop

```bash
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8080" > .env.local
npm run dev      # http://localhost:3000 (backend must be running on :8080)
```

## Test

```bash
npm test         # Vitest + React Testing Library
```

## Build / Docker

Built and run together with the backend from the `tramerli/` container root:

```bash
docker compose up -d --build frontend
```

`NEXT_PUBLIC_API_URL` is inlined at build time (the browser makes the API calls), passed
as a build arg and defaulting to `http://localhost:8080`.

## Structure

- `app/page.tsx` — landing page (`/`)
- `app/hesapla/page.tsx` — calculator (`/hesapla`)
- `components/VehicleSelect.tsx` — cascading brand → model → year (native selects)
- `components/TramerRows.tsx` — dynamic tramer rows (month + year + amount)
- `components/ResultCard.tsx` — result display
- `lib/api.ts` — typed backend client; `lib/format.ts` — tr-TR currency/percent
