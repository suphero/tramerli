# Paylaş / Kaydet (PNG + link) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hesaplama sonucuna Linki kopyala / Görseli indir / mobil Paylaş eylemleri ekle; paylaşılan leaf linklerinin OG önizlemesini tek Satori rotasıyla araç + tramerli değere kişiselleştir.

**Architecture:** Tramer durumu leaf URL'inde tekrarlanabilir `t=YYYY-MM-DD:tutar` query paramıyla taşınır (`lib/share.ts` tek doğruluk kaynağı). `app/api/og/route.tsx` bu paramlardan gerçek hesapla Satori PNG üretir (Workers Cache 6s); leaf `generateMetadata` aynı URL'i `og:image` yapar; `ShareActions` client bileşeni aynı URL'den indirme/native paylaşım yapar. Hesaplayıcılar `t`'den hidrasyon yapar ve URL'i `replaceState` ile senkron tutar.

**Tech Stack:** Next.js 16 App Router (searchParams = Promise!), `next/og` ImageResponse (OpenNext Cloudflare wasm resvg ile destekliyor — doğrulandı), React 19, Vitest + RTL, IBM Plex Sans TTF (base64 vendored).

**Spec:** `docs/superpowers/specs/2026-07-02-paylas-kaydet-design.md` — tüm gereksinimlerin kaynağı.

## Global Constraints

- Next.js 16: `params` VE `searchParams` **Promise**'tir; `await` edilir. `node_modules/next/dist/docs/` şüphede tek referans.
- Tüm kullanıcı metinleri Türkçe; para `formatCurrency` (`lib/format.ts`), dönem `formatMonthYear`.
- `t` doğrulama kuralları: gerçek `YYYY-MM-DD` takvim tarihi, tutar tam sayı ≥ 0, en çok **10** kayıt (fazlası atılır), geçersiz olan **sessizce atlanır**.
- Leaf sayfalar `force-dynamic` kalır; canonical parametresiz temiz URL'de kalır (mevcut davranış — dokunma).
- Cevap-önce: ShareActions yalnız `result` varken render edilir.
- Her task sonunda: ilgili testler + `npm run lint` + `npm run typecheck` yeşil → commit (`Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` footer'ı).
- TDD: önce kırmızı test, koşup kırıldığını GÖR, sonra minimal implementasyon.

---

### Task 1: `lib/share.ts` — t paramı parse/serialize + ortak tarih doğrulaması

**Files:**
- Create: `lib/share.ts`
- Create: `lib/share.test.ts`
- Modify: `app/api/calculate/route.ts` (yerel `isValidISODate` silinir, `@/lib/share`'den import edilir)

**Interfaces:**
- Produces: `parseTramerParams(value: string | string[] | undefined | null): Tramer[]`,
  `serializeTramerParams(tramers: Tramer[]): string` (boşsa `""`, doluysa `"t=2024-01-15%3A50000&t=…"`),
  `isValidISODate(s: string): boolean`, `MAX_URL_TRAMERS = 10`. (`Tramer` = `{ date: string; amount: number }`, `lib/api.ts`'ten type-import — `lib/share.ts` client+server ortak dosyadır, **`server-only` import ETME**.)

- [ ] **Step 1: Kırmızı testleri yaz** — `lib/share.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { parseTramerParams, serializeTramerParams, MAX_URL_TRAMERS } from "@/lib/share";

describe("parseTramerParams", () => {
  it("parses a single valid t value", () => {
    expect(parseTramerParams("2024-01-15:50000")).toEqual([{ date: "2024-01-15", amount: 50000 }]);
  });
  it("parses multiple values and skips invalid ones silently", () => {
    expect(
      parseTramerParams(["2024-01-15:50000", "junk", "2026-13-01:5", "2025-03-01:0", "2024-02-01:-5", "2024-02-01:1.5"])
    ).toEqual([
      { date: "2024-01-15", amount: 50000 },
      { date: "2025-03-01", amount: 0 },
    ]);
  });
  it("returns [] for undefined/null/empty", () => {
    expect(parseTramerParams(undefined)).toEqual([]);
    expect(parseTramerParams(null)).toEqual([]);
    expect(parseTramerParams([])).toEqual([]);
  });
  it("caps at MAX_URL_TRAMERS, keeping the first 10", () => {
    const vals = Array.from({ length: 15 }, (_, i) => `2024-01-0${(i % 9) + 1}:${i + 1}`);
    const out = parseTramerParams(vals);
    expect(out).toHaveLength(MAX_URL_TRAMERS);
    expect(out[0].amount).toBe(1);
  });
});

describe("serializeTramerParams", () => {
  it("round-trips through parse", () => {
    const tramers = [{ date: "2024-01-15", amount: 50000 }, { date: "2025-03-01", amount: 20000 }];
    const qs = new URLSearchParams(serializeTramerParams(tramers));
    expect(parseTramerParams(qs.getAll("t"))).toEqual(tramers);
  });
  it("returns empty string for no tramers", () => {
    expect(serializeTramerParams([])).toBe("");
  });
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run lib/share.test.ts` → FAIL ("Cannot find module '@/lib/share'" beklenir).

- [ ] **Step 3: Minimal implementasyon** — `lib/share.ts`:

```ts
// t query paramı sözleşmesi (paylaşım linkleri): tek doğruluk kaynağı.
// Client + server ortak dosya — server-only IMPORT ETME.
import type { Tramer } from "@/lib/api";

export const MAX_URL_TRAMERS = 10;

// Katı YYYY-MM-DD + gerçek takvim tarihi; değer SQL string karşılaştırmasına
// girer (lib/db.ts priceAt) — bozuk tarih sessizce hiçbir şeyle eşleşmez.
export function isValidISODate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

/** `t` param değer(ler)ini Tramer listesine çevirir. Geçersizler sessizce
 *  atlanır; ilk MAX_URL_TRAMERS kayıt alınır — sayfa/og asla kırılmaz. */
export function parseTramerParams(value: string | string[] | undefined | null): Tramer[] {
  if (!value) return [];
  const raw = Array.isArray(value) ? value : [value];
  const out: Tramer[] = [];
  for (const item of raw) {
    if (out.length >= MAX_URL_TRAMERS) break;
    const sep = item.indexOf(":");
    if (sep <= 0) continue;
    const date = item.slice(0, sep);
    const amount = Number(item.slice(sep + 1));
    if (!isValidISODate(date) || !Number.isInteger(amount) || amount < 0) continue;
    out.push({ date, amount });
  }
  return out;
}

/** Tramer listesini query string'e çevirir ("" | "t=…&t=…"). */
export function serializeTramerParams(tramers: Tramer[]): string {
  const qs = new URLSearchParams();
  for (const t of tramers.slice(0, MAX_URL_TRAMERS)) qs.append("t", `${t.date}:${t.amount}`);
  return qs.toString();
}
```

- [ ] **Step 4: Testlerin geçtiğini gör** — `npx vitest run lib/share.test.ts` → PASS.

- [ ] **Step 5: calculate route'u DRY'la** — `app/api/calculate/route.ts`'te yerel `isValidISODate` fonksiyonunu (yorumuyla birlikte) sil, en üste `import { isValidISODate } from "@/lib/share";` ekle. Davranış birebir aynı.

- [ ] **Step 6: Tam kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add lib/share.ts lib/share.test.ts app/api/calculate/route.ts
git commit -m "feat(share): t param parse/serialize sözleşmesi — ortak tarih doğrulamasıyla"
```

---

### Task 2: OG fontları — IBM Plex Sans TTF'lerini vendorla (base64 modül)

**Files:**
- Create: `lib/og/fonts/plex-sans-400.ts` (üretilir — elle yazılmaz)
- Create: `lib/og/fonts/plex-sans-700.ts` (üretilir)
- Create: `lib/og/fonts.ts`

**Interfaces:**
- Produces: `ogFonts(): { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" }[]` — `ImageResponse`'ın `fonts` opsiyonuna verilir. Satori woff2 OKUMAZ; TTF gerekir. `next/font` çıktısı kullanılamaz.

- [ ] **Step 1: TTF'leri indir** (Google Fonts css2, bilinmeyen UA'ya TTF döner; IBM Plex Sans OFL lisanslı):

```bash
SCRATCH=$(mktemp -d)
curl -sL -A "curl/8" "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;700" -o "$SCRATCH/css"
grep -o "https://fonts.gstatic.com/[^)]*\.ttf" "$SCRATCH/css"   # 2 URL beklenir (400, 700)
# İlk URL 400, ikinci 700 (css sırasıyla) — sırayı css içindeki font-weight bloklarından doğrula:
curl -sL "<400-url>" -o "$SCRATCH/plex400.ttf"
curl -sL "<700-url>" -o "$SCRATCH/plex700.ttf"
ls -la "$SCRATCH"   # her biri ~300-500KB beklenir
```

- [ ] **Step 2: Base64 TS modüllerini üret:**

```bash
mkdir -p lib/og/fonts
node -e '
const fs = require("fs");
for (const [src, dst, name] of [["'$SCRATCH'/plex400.ttf","lib/og/fonts/plex-sans-400.ts","PLEX_SANS_400_B64"],["'$SCRATCH'/plex700.ttf","lib/og/fonts/plex-sans-700.ts","PLEX_SANS_700_B64"]]) {
  const b = fs.readFileSync(src).toString("base64");
  fs.writeFileSync(dst, `/* eslint-disable */\n// IBM Plex Sans (OFL) — Satori/ImageResponse için base64 TTF. Üretildi: docs/superpowers/plans/2026-07-02-paylas-kaydet.md Task 2.\nexport const ${name} =\n  "${b}";\n`);
}
console.log("written");
'
```

- [ ] **Step 3: Loader'ı yaz** — `lib/og/fonts.ts`:

```ts
import "server-only";
// Satori font verisi ister (TTF ArrayBuffer). Base64 modülleri Worker bundle'ına
// gömülü — dev/preview/prod'da fetch'siz, deterministik. Decode maliyeti tek sefer.
import { PLEX_SANS_400_B64 } from "./fonts/plex-sans-400";
import { PLEX_SANS_700_B64 } from "./fonts/plex-sans-700";

function decode(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" };
let cached: OgFont[] | null = null;

export function ogFonts(): OgFont[] {
  if (!cached) {
    cached = [
      { name: "IBM Plex Sans", data: decode(PLEX_SANS_400_B64), weight: 400, style: "normal" },
      { name: "IBM Plex Sans", data: decode(PLEX_SANS_700_B64), weight: 700, style: "normal" },
    ];
  }
  return cached;
}
```

- [ ] **Step 4: Kapı + commit** (fonts modülleri test edilmez — binary vendoring; Task 8 preview'da gerçek render doğrular):

```bash
npm run lint && npm run typecheck
git add lib/og/fonts/ lib/og/fonts.ts
git commit -m "feat(og): IBM Plex Sans TTF vendored (base64) + Satori font loader"
```

---

### Task 3: `lib/og/card.tsx` — saf Satori kart şablonu

**Files:**
- Create: `lib/og/card.tsx`
- Create: `lib/og/card.test.tsx`

**Interfaces:**
- Consumes: `formatCurrency`, `formatPercent` (`@/lib/format`).
- Produces: `buildShareCard(props: ShareCardProps): ReactElement` ve
  `type ShareCardProps = { year: number; brandName: string; modelName: string; valueWithTramer: number; currentPrice: number; currentTramer: number; totalRatio: number; hasTramer: boolean; stale: boolean; periodLabel: string }`.
  Satori kısıtı: her kapsayıcı `display:"flex"`, stiller inline — Tailwind YOK.

- [ ] **Step 1: Kırmızı test** — `lib/og/card.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildShareCard } from "@/lib/og/card";

const base = {
  year: 2020, brandName: "ALFA ROMEO", modelName: "GIULIA 2.0",
  valueWithTramer: 2464197, currentPrice: 2509465, currentTramer: 45268,
  totalRatio: 0.018, hasTramer: true, stale: false, periodLabel: "Haziran 2026",
};

describe("buildShareCard", () => {
  it("renders vehicle title, tramerli value and TSB source stamp", () => {
    const html = renderToStaticMarkup(buildShareCard(base));
    expect(html).toContain("2020 ALFA ROMEO GIULIA 2.0");
    expect(html).toContain("₺2.464.197");
    expect(html).toContain("Aracınızın tramerli değeri");
    expect(html).toContain("Tramer etkisi");
    expect(html).toContain("Kaynak: TSB Kasko Değer Listesi · Haziran 2026");
    expect(html).toContain("tramerli.com");
  });
  it("without tramer shows the base-value heading and no tramer line", () => {
    const html = renderToStaticMarkup(buildShareCard({ ...base, hasTramer: false, currentTramer: 0, totalRatio: 0, valueWithTramer: 2509465 }));
    expect(html).toContain("Güncel değer");
    expect(html).not.toContain("Tramer etkisi");
  });
  it("stale price switches heading to 'Son bilinen değer'", () => {
    const html = renderToStaticMarkup(buildShareCard({ ...base, hasTramer: false, stale: true }));
    expect(html).toContain("Son bilinen değer");
  });
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run lib/og/card.test.tsx` → FAIL (modül yok).

- [ ] **Step 3: Şablonu yaz** — `lib/og/card.tsx` (statik OG kartının DNA'sı: navy-2 `#0A1D33`, panel `#102A47`, gold `#C2912F`, gövde `#B9C6D8`):

```tsx
import type { ReactElement } from "react";
import { formatCurrency, formatPercent } from "@/lib/format";

export type ShareCardProps = {
  year: number; brandName: string; modelName: string;
  valueWithTramer: number; currentPrice: number; currentTramer: number; totalRatio: number;
  hasTramer: boolean; stale: boolean; periodLabel: string;
};

// Satori şablonu: inline stil + her kapsayıcıda display:flex (Satori kısıtı).
// ResultCard'la aynı dürüstlük kuralları: bayat fiyat "Son bilinen değer" der.
export function buildShareCard(p: ShareCardProps): ReactElement {
  const heading = p.hasTramer
    ? "Aracınızın tramerli değeri"
    : p.stale ? "Son bilinen değer" : "Güncel değer";
  return (
    <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", backgroundColor: "#0A1D33", color: "#fff", padding: "56px 72px", fontFamily: "IBM Plex Sans" }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 34, fontWeight: 700 }}>
        <span>Tramer</span><span style={{ color: "#C2912F" }}>li</span>
        <span style={{ marginLeft: "auto", fontSize: 22, fontWeight: 400, color: "#7E8DA3" }}>tramerli.com</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: 30, color: "#B9C6D8" }}>
          {p.year} {p.brandName} {p.modelName}
        </div>
        <div style={{ display: "flex", marginTop: 18, fontSize: 22, textTransform: "uppercase", letterSpacing: 2, color: "#7E8DA3" }}>{heading}</div>
        <div style={{ display: "flex", marginTop: 6, fontSize: 96, fontWeight: 700, color: "#fff" }}>
          {formatCurrency(p.valueWithTramer)}
        </div>
        {p.hasTramer && (
          <div style={{ display: "flex", marginTop: 14, fontSize: 26, color: "#B9C6D8" }}>
            <span>Tramersiz {formatCurrency(p.currentPrice)}</span>
            <span style={{ marginLeft: 24, color: "#E2A23B" }}>
              Tramer etkisi −{formatCurrency(p.currentTramer)} ({formatPercent(p.totalRatio)})
            </span>
          </div>
        )}
      </div>
      <div style={{ display: "flex", fontSize: 20, color: "#7E8DA3", borderTop: "1px solid rgba(159,176,198,.25)", paddingTop: 20 }}>
        Kaynak: TSB Kasko Değer Listesi · {p.periodLabel}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Geçtiğini gör** — `npx vitest run lib/og/card.test.tsx` → PASS.

- [ ] **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add lib/og/card.tsx lib/og/card.test.tsx
git commit -m "feat(og): paylaşım kartı Satori şablonu — ResultCard dürüstlük kurallarıyla"
```

---

### Task 4: `app/api/og/route.tsx` — görsel rotası (doğrulama + veri + cache)

**Files:**
- Create: `app/api/og/route.tsx`
- Create: `app/api/og/route.test.tsx`

**Interfaces:**
- Consumes: `parseTramerParams` (Task 1), `buildShareCard` (Task 3), `ogFonts` (Task 2), `getVehicle` (`@/lib/catalog`), `runCalculate` (`@/lib/catalog-service`), `getDb` (`@/lib/d1`), `formatMonthYear`/`isPriceStale` (`@/lib/format`).
- Produces: `GET /api/og?year&brand&model[&t=…]` → 200 `image/png` | 400 | 404. Frontend bu URL şemasına bağlanır (Task 5, 6).

- [ ] **Step 1: Kırmızı testler** — `app/api/og/route.test.tsx` (calculate route test deseni; `next/og` + veri katmanı mock):

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("next/og", () => ({
  ImageResponse: vi.fn().mockImplementation(
    () => new Response("png-stub", { status: 200, headers: { "content-type": "image/png" } })
  ),
}));
vi.mock("@/lib/d1", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@/lib/og/fonts", () => ({ ogFonts: () => [] }));
vi.mock("@/lib/catalog", () => ({ getVehicle: vi.fn() }));
vi.mock("@/lib/catalog-service", () => ({ runCalculate: vi.fn() }));
import { GET } from "./route";
import { getVehicle } from "@/lib/catalog";
import { runCalculate } from "@/lib/catalog-service";
import { ImageResponse } from "next/og";

const VEHICLE = {
  year: 2020, brand: { code: 3, name: "ALFA ROMEO", slug: "alfa-romeo" },
  model: { code: 1026, name: "GIULIA 2.0", slug: "giulia-2-0" },
  current_price: 2509465, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2020],
};
const CALC = {
  current_price: 2509465, total_ratio: 0.018, current_tramer: 45268, value_with_tramer: 2464197,
  price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: [], monthly: [],
};
const get = (qs: string) => GET(new Request(`http://x/api/og${qs}`));

beforeEach(() => {
  vi.mocked(getVehicle).mockReset().mockResolvedValue(VEHICLE);
  vi.mocked(runCalculate).mockReset().mockResolvedValue(CALC);
  vi.mocked(ImageResponse).mockClear();
});

describe("og route", () => {
  it("400 when year/brand/model missing or invalid", async () => {
    expect((await get("?brand=a&model=b")).status).toBe(400);
    expect((await get("?year=abc&brand=a&model=b")).status).toBe(400);
    expect((await get("?year=2020&brand=&model=b")).status).toBe(400);
  });
  it("404 for an unknown vehicle", async () => {
    vi.mocked(getVehicle).mockResolvedValueOnce(null);
    expect((await get("?year=2020&brand=yok&model=yok")).status).toBe(404);
  });
  it("200 image/png with tramers passed through to the calculation", async () => {
    const res = await get("?year=2020&brand=alfa-romeo&model=giulia-2-0&t=2024-01-15:50000");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(runCalculate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      brand_code: 3, model_code: 1026, year: 2020,
      tramers: [{ date: "2024-01-15", amount: 50000 }],
    }));
  });
  it("invalid t values are silently dropped (base-value card, no 4xx)", async () => {
    const res = await get("?year=2020&brand=alfa-romeo&model=giulia-2-0&t=junk");
    expect(res.status).toBe(200);
    expect(runCalculate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tramers: [] }));
  });
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run app/api/og/route.test.tsx` → FAIL (route yok).

- [ ] **Step 3: Rotayı yaz** — `app/api/og/route.tsx`:

```tsx
import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { getVehicle } from "@/lib/catalog";
import { runCalculate } from "@/lib/catalog-service";
import { getDb } from "@/lib/d1";
import { parseTramerParams } from "@/lib/share";
import { buildShareCard } from "@/lib/og/card";
import { ogFonts } from "@/lib/og/fonts";
import { formatMonthYear, isPriceStale } from "@/lib/format";

export const dynamic = "force-dynamic";

// Veri aylık (TSB) — lib/catalog.ts CATALOG_TTL_SECONDS ile aynı gerekçe.
const OG_TTL_SECONDS = 21600;

type CacheLike = { match(req: Request): Promise<Response | undefined>; put(req: Request, res: Response): Promise<void> };
function getCache(): CacheLike | null {
  const c = (globalThis as unknown as { caches?: { default?: CacheLike } }).caches;
  return c?.default ?? null;
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  const year = Number(u.searchParams.get("year"));
  const brand = u.searchParams.get("brand");
  const model = u.searchParams.get("model");
  if (!Number.isInteger(year) || !brand || !model) {
    return NextResponse.json({ error: "invalid params" }, { status: 400 });
  }
  const tramers = parseTramerParams(u.searchParams.getAll("t"));

  // Best-effort Workers Cache (lib/cache.ts ilkesi): yok/hata → canlı üretim.
  const cache = getCache();
  const cacheKey = new Request(u.toString());
  if (cache) {
    try { const hit = await cache.match(cacheKey); if (hit) return hit; } catch { /* canlıya düş */ }
  }

  const v = await getVehicle(year, brand, model);
  if (!v) return NextResponse.json({ error: "unknown vehicle" }, { status: 404 });
  const calc = await runCalculate(getDb(), {
    brand_code: v.brand.code, model_code: v.model.code, year, tramers,
  });
  if (!calc) return NextResponse.json({ error: "no price" }, { status: 404 });

  const res = new ImageResponse(
    buildShareCard({
      year, brandName: v.brand.name, modelName: v.model.name,
      valueWithTramer: calc.value_with_tramer, currentPrice: calc.current_price,
      currentTramer: calc.current_tramer, totalRatio: calc.total_ratio,
      hasTramer: calc.total_ratio > 0,
      stale: isPriceStale(calc.price_valid_to, new Date()),
      periodLabel: formatMonthYear(calc.price_valid_from),
    }),
    {
      width: 1200, height: 630, fonts: ogFonts(),
      headers: { "Cache-Control": `public, max-age=${OG_TTL_SECONDS}` },
    }
  );
  if (cache) {
    try { await cache.put(cacheKey, res.clone()); } catch { /* best-effort */ }
  }
  return res;
}
```

- [ ] **Step 4: Geçtiğini gör** — `npx vitest run app/api/og/route.test.tsx` → PASS.

- [ ] **Step 5: Dev'de gerçek render'ı gör** (Satori bu ortamda gerçekten çalışır):

```bash
PORT=3101 npm run dev &   # hazır olunca:
curl -s -o /tmp/og-test.png -w "%{http_code} %{content_type} %{size_download}B\n" \
  "http://localhost:3101/api/og?year=2020&brand=alfa-romeo&model=giulia-2-0-200-sprint-rwd-at&t=2024-01-15:50000"
# Beklenen: 200 image/png >20000B. PNG'yi AÇ ve BAK (Read tool): başlık/değer/damga doğru mu, Türkçe karakterler tam mı?
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3101/api/og?year=2020&brand=yok&model=yok"   # 404
kill %1
```

- [ ] **Step 6: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add app/api/og/
git commit -m "feat(og): /api/og — gerçek hesapla kişiselleşmiş Satori PNG (Workers Cache 6s)"
```

---

### Task 5: Leaf `generateMetadata` — dinamik `og:image` bağlama

**Files:**
- Modify: `app/hesapla/[year]/[brand]/[model]/page.tsx` (yalnız `generateMetadata`)
- Modify: `app/hesapla/[year]/[brand]/[model]/page.test.tsx` (metadata testleri ekle)

**Interfaces:**
- Consumes: `parseTramerParams`, `serializeTramerParams` (Task 1); `/api/og` URL şeması (Task 4).
- Produces: leaf sayfalarda `openGraph.images` + `twitter.images` = `/api/og?...`; `t` paramı varsa og URL'ine aynen taşınır.

- [ ] **Step 1: Kırmızı test** — mevcut leaf test dosyasına ekle (dosyanın mevcut mock'ları `getVehicle`'ı zaten mock'luyor; `generateMetadata`'yı import edip çağır):

```tsx
it("generateMetadata sets the dynamic og image for the vehicle", async () => {
  const md = await generateMetadata({
    params: Promise.resolve({ year: "2020", brand: "bmw", model: "320i" }),
    searchParams: Promise.resolve({}),
  });
  const og = (md.openGraph?.images as { url: string }[])[0];
  expect(og.url).toBe("/api/og?year=2020&brand=bmw&model=320i");
});

it("generateMetadata carries valid t params into the og image URL", async () => {
  const md = await generateMetadata({
    params: Promise.resolve({ year: "2020", brand: "bmw", model: "320i" }),
    searchParams: Promise.resolve({ t: ["2024-01-15:50000", "junk"] }),
  });
  const og = (md.openGraph?.images as { url: string }[])[0];
  expect(og.url).toBe("/api/og?year=2020&brand=bmw&model=320i&t=2024-01-15%3A50000");
});
```

(Testin üstünde `generateMetadata`'yı da import et; leaf testin mevcut `vi.mock("@/lib/catalog")` mock'una `getVehicle` dönüşü ekle — mevcut leaf page test dosyasındaki desenle: `getVehicle` mock'u `{ year: 2020, brand: { code: 3, name: "BMW", slug: "bmw" }, model: { code: 320, name: "320i", slug: "320i" }, current_price: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2020] }` döndürmeli.)

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run "app/hesapla/[year]/[brand]/[model]/page.test.tsx"` → yeni 2 test FAIL.

- [ ] **Step 3: `generateMetadata`'yı güncelle** — imza + og alanları:

```tsx
import { parseTramerParams, serializeTramerParams } from "@/lib/share";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(
  { params, searchParams }: { params: Params; searchParams: SearchParams }
): Promise<Metadata> {
  const { year, brand, model } = await params;
  const sp = await searchParams;
  const v = await getVehicle(Number(year), brand, model);
  if (!v) {
    return { title: `${year} Güncel Piyasa Değeri | ${SITE_NAME}` };
  }
  const canonicalPath = `/hesapla/${year}/${v.brand.slug}/${v.model.slug}`;
  const qs = serializeTramerParams(parseTramerParams(sp.t));
  const ogUrl = `/api/og?year=${year}&brand=${v.brand.slug}&model=${v.model.slug}${qs ? `&${qs}` : ""}`;
  return {
    title: `${year} ${v.brand.name} ${v.model.name} Kaç Para Eder? Güncel Tramerli Değeri | ${SITE_NAME}`,
    description: `${year} ${v.brand.name} ${v.model.name} güncel piyasa değeri ${formatCurrency(v.current_price)}. TSB kasko baz alınarak hesaplanan tramer etkili araç değeri.`,
    alternates: { canonical: canonicalPath },   // canonical TEMİZ kalır — t taşınmaz
    openGraph: { images: [{ url: ogUrl, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", images: [ogUrl] },
  };
}
```

- [ ] **Step 4: Geçtiğini gör** — aynı test komutu → PASS.

- [ ] **Step 5: ÖNEMLİ — kök dosya-konvansiyonu çakışma doğrulaması.** Kökteki `app/opengraph-image.png` dosya konvansiyonu tüm segmentlere og:image enjekte eder; leaf'in metadata'sı onu **ezmeli**. Dev'de doğrula:

```bash
PORT=3101 npm run dev &
curl -s "http://localhost:3101/hesapla/2020/alfa-romeo/giulia-2-0-200-sprint-rwd-at?t=2024-01-15:50000" \
  | grep -o '<meta property="og:image" content="[^"]*"' 
# BEKLENEN: /api/og?...&t=... içeren TEK og:image. 
# EĞER opengraph-image.png da görünüyorsa / öncelik kazanıyorsa (bilinen Next davranış riski):
#   → app/opengraph-image.png + .alt.txt dosyalarını public/og-default.png'ye taşı,
#     app/layout.tsx metadata'sına `openGraph: { ..., images: ["/og-default.png"] }` +
#     `twitter: { ..., images: ["/og-default.png"] }` ekle (statik kart leaf-dışında sürer),
#     bu adımı ve kararı commit mesajında not et.
curl -s "http://localhost:3101/" | grep -c "opengraph-image\|og-default"   # kök statik og hâlâ duruyor mu: >=1
kill %1
```

- [ ] **Step 6: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add "app/hesapla/[year]/[brand]/[model]/page.tsx" "app/hesapla/[year]/[brand]/[model]/page.test.tsx"
git commit -m "feat(seo): leaf sayfalarda per-araç dinamik og:image — t paramı önizlemeye taşınır"
```

---

### Task 6: `ShareActions` + `ValuationCard.actions` + GA event'i

**Files:**
- Create: `components/ShareActions.tsx`
- Create: `components/ShareActions.test.tsx`
- Modify: `components/ValuationCard.tsx` (opsiyonel `actions` prop)
- Modify: `lib/analytics.ts` (`trackShare`)
- Modify: `components/VehicleCalculator.tsx` (actions bağla)
- Modify: `app/hesapla/page.tsx` (actions bağla)

**Interfaces:**
- Consumes: `serializeTramerParams` (Task 1), `/api/og` URL şeması (Task 4).
- Produces: `ShareActions({ year, brandSlug, modelSlug, brandName, modelName, tramers }: { year: number; brandSlug: string; modelSlug: string; brandName?: string | null; modelName?: string | null; tramers: Tramer[] })`;
  `ValuationCard({ vehicle, result, actions }: { vehicle: ReactNode; result: CalcResult | null; actions?: ReactNode })` — `actions` yalnız `result` varken render edilir;
  `trackShare(kind: "link" | "image" | "native", v: { year: number; brand?: string | null; model?: string | null; tramerCount: number }): void`.

- [ ] **Step 1: Kırmızı testler** — `components/ShareActions.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect, vi } from "vitest";
import { ShareActions } from "@/components/ShareActions";

const props = {
  year: 2020, brandSlug: "alfa-romeo", modelSlug: "giulia-2-0",
  brandName: "ALFA ROMEO", modelName: "GIULIA 2.0",
  tramers: [{ date: "2024-01-15", amount: 50000 }],
};

it("copies the share link (with t params) to the clipboard", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  render(<ShareActions {...props} />);
  await userEvent.click(screen.getByRole("button", { name: /linki kopyala/i }));
  expect(writeText).toHaveBeenCalledWith(
    expect.stringContaining("/hesapla/2020/alfa-romeo/giulia-2-0?t=2024-01-15%3A50000")
  );
  expect(await screen.findByText(/kopyalandı/i)).toBeInTheDocument();
});

it("download fetches the og image with t params", async () => {
  const blob = new Blob(["png"], { type: "image/png" });
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() }));
  render(<ShareActions {...props} />);
  await userEvent.click(screen.getByRole("button", { name: /görseli indir/i }));
  expect(fetchMock).toHaveBeenCalledWith("/api/og?year=2020&brand=alfa-romeo&model=giulia-2-0&t=2024-01-15%3A50000");
});

it("failed download shows a retry warning instead of breaking", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  render(<ShareActions {...props} />);
  await userEvent.click(screen.getByRole("button", { name: /görseli indir/i }));
  expect(await screen.findByText(/görsel alınamadı/i)).toBeInTheDocument();
});

it("native share button hidden when navigator.canShare is unavailable", () => {
  render(<ShareActions {...props} />);
  expect(screen.queryByRole("button", { name: /^paylaş/i })).toBeNull();
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run components/ShareActions.test.tsx` → FAIL (modül yok).

- [ ] **Step 3: `trackShare` ekle** — `lib/analytics.ts` sonuna:

```ts
// Paylaşım eylemleri (link kopyalama / PNG indirme / native paylaşım) — PII'siz.
export function trackShare(
  kind: "link" | "image" | "native",
  v: { year: number; brand?: string | null; model?: string | null; tramerCount: number },
): void {
  if (!process.env.NEXT_PUBLIC_GA_ID) return;
  sendGAEvent("event", `share_${kind}`, {
    vehicle_year: v.year,
    ...(v.brand ? { brand_name: v.brand } : {}),
    ...(v.model ? { model_name: v.model } : {}),
    tramer_count: v.tramerCount,
  });
}
```

- [ ] **Step 4: `ShareActions`'ı yaz** — `components/ShareActions.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { Link2, Download, Share2, Check } from "lucide-react";
import type { Tramer } from "@/lib/api";
import { serializeTramerParams } from "@/lib/share";
import { trackShare } from "@/lib/analytics";
import { Button } from "@/components/ui/button";

type Props = {
  year: number; brandSlug: string; modelSlug: string;
  brandName?: string | null; modelName?: string | null;
  tramers: Tramer[];
};

/** Sonucun ALTINDA yaşar (cevap-önce). Linki kopyala + Görseli indir + destekli
 *  tarayıcıda native Paylaş. Paylaşılan link t paramlarıyla aynı sonucu açar. */
export function ShareActions({ year, brandSlug, modelSlug, brandName, modelName, tramers }: Props) {
  const [copied, setCopied] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  // navigator.canShare hidrasyon uyuşmazlığı yaratmasın diye mount sonrası okunur.
  const [canNative, setCanNative] = useState(false);
  useEffect(() => {
    setCanNative(
      typeof navigator !== "undefined" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [new File([""], "x.png", { type: "image/png" })] })
    );
  }, []);

  const qs = serializeTramerParams(tramers);
  const sharePath = `/hesapla/${year}/${brandSlug}/${modelSlug}${qs ? `?${qs}` : ""}`;
  const ogPath = `/api/og?year=${year}&brand=${brandSlug}&model=${modelSlug}${qs ? `&${qs}` : ""}`;
  const fileName = `tramerli-${modelSlug}-${year}.png`;
  const labels = { year, brand: brandName, model: modelName, tramerCount: tramers.length };

  async function copyLink() {
    const url = `${window.location.origin}${sharePath}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = url; document.body.appendChild(ta); ta.select();
        document.execCommand("copy"); document.body.removeChild(ta);
      } catch {
        window.prompt("Bağlantıyı kopyalayın:", url);
      }
    }
    setCopied(true);
    trackShare("link", labels);
    setTimeout(() => setCopied(false), 2000);
  }

  // Spec: indirme hatasında inline "tekrar deneyin" uyarısı — düz <a download>
  // hatayı yakalayamaz, fetch-tabanlı programatik indirme kullanılır.
  async function downloadImage() {
    setDownloadError(false);
    try {
      const resp = await fetch(ogPath);
      if (!resp.ok) throw new Error("og fetch failed");
      const url = URL.createObjectURL(await resp.blob());
      const a = document.createElement("a");
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      trackShare("image", labels);
    } catch {
      setDownloadError(true);
    }
  }

  async function shareNative() {
    try {
      const resp = await fetch(ogPath);
      if (!resp.ok) throw new Error("og fetch failed");
      const file = new File([await resp.blob()], fileName, { type: "image/png" });
      await navigator.share({
        files: [file],
        title: `${year} ${brandName ?? ""} ${modelName ?? ""} — Tramerli değeri`,
        url: `${window.location.origin}${sharePath}`,
      });
      trackShare("native", labels);
    } catch {
      /* kullanıcı iptali ya da geçici hata — sessiz */
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
      <Button type="button" variant="outline" size="sm" onClick={copyLink}>
        {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
        {copied ? "Kopyalandı" : "Linki kopyala"}
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={downloadImage}>
        <Download aria-hidden="true" /> Görseli indir
      </Button>
      {canNative && (
        <Button type="button" variant="outline" size="sm" onClick={shareNative}>
          <Share2 aria-hidden="true" /> Paylaş
        </Button>
      )}
      {downloadError && (
        <p className="w-full text-xs text-destructive">Görsel alınamadı — lütfen tekrar deneyin.</p>
      )}
    </div>
  );
}
```

- [ ] **Step 5: `ValuationCard`'a `actions` prop'u ekle:**

```tsx
export function ValuationCard({
  vehicle,
  result,
  actions,
}: {
  vehicle: ReactNode;
  result: CalcResult | null;
  actions?: ReactNode;
}) {
  return (
    <Card className="overflow-visible">
      <CardContent className="space-y-4">
        {vehicle}
        {result && <ResultCardBody result={result} />}
        {result && actions}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 6: İki tüketiciye bağla.**
  `components/VehicleCalculator.tsx` — ValuationCard çağrısına ekle:

```tsx
import { ShareActions } from "@/components/ShareActions";
// ...
<ValuationCard
  vehicle={/* mevcut vehicle node aynen */}
  result={result}
  actions={
    <ShareActions
      year={year} brandSlug={brand.slug} modelSlug={model.slug}
      brandName={brand.name} modelName={model.name} tramers={tramers}
    />
  }
/>
```

  `app/hesapla/page.tsx` — ValuationCard çağrısına ekle (slug'lar seçim tamamlanınca dolu):

```tsx
import { ShareActions } from "@/components/ShareActions";
// ...
<ValuationCard
  vehicle={vehicleHeader}
  result={result}
  actions={
    ready && vehicle.brandSlug && vehicle.modelSlug ? (
      <ShareActions
        year={vehicle.year!} brandSlug={vehicle.brandSlug} modelSlug={vehicle.modelSlug}
        brandName={vehicle.brandName} modelName={vehicle.modelName} tramers={tramers}
      />
    ) : undefined
  }
/>
```

- [ ] **Step 7: Geçtiğini gör** — `npx vitest run components/ShareActions.test.tsx components/VehicleCalculator.test.tsx app/hesapla/page.test.tsx` → PASS (mevcut testler de bozulmamalı; ShareActions yalnız result varken göründüğü için sonuçsuz snapshot'lar değişmez).

- [ ] **Step 8: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add components/ShareActions.tsx components/ShareActions.test.tsx components/ValuationCard.tsx lib/analytics.ts components/VehicleCalculator.tsx app/hesapla/page.tsx
git commit -m "feat(share): sonucun altında Linki kopyala / Görseli indir / native Paylaş"
```

---

### Task 7: Hidrasyon + URL durumu — `t` paramından sonuca

**Files:**
- Modify: `components/TramerRows.tsx` (`initial` prop)
- Modify: `components/TramerRows.test.tsx` (hidrasyon testi)
- Modify: `components/VehicleCalculator.tsx` (`initialTramers` prop + replaceState)
- Modify: `components/VehicleCalculator.test.tsx`
- Modify: `app/hesapla/[year]/[brand]/[model]/page.tsx` (searchParams → initialTramers)
- Modify: `app/hesapla/page.tsx` (replaceState'e t paramları)

**Interfaces:**
- Consumes: `parseTramerParams`, `serializeTramerParams` (Task 1).
- Produces: `TramerRows({ vehicleYear, onChange, initial }: { vehicleYear: number | null; onChange: (tramers: Tramer[]) => void; initial?: Tramer[] })`;
  `VehicleCalculator({ year, brand, model, priceHistory, initialTramers }: VehicleCalculatorProps & { initialTramers?: Tramer[] })`.

- [ ] **Step 1: Kırmızı test — TramerRows hidrasyonu** (`components/TramerRows.test.tsx`'e ekle):

```tsx
it("seeds rows from initial tramers and reports them via onChange", () => {
  const onChange = vi.fn();
  render(<TramerRows vehicleYear={2020} onChange={onChange} initial={[{ date: "2024-01-01", amount: 50000 }]} />);
  expect(screen.getByLabelText("Ay")).toHaveValue("1");
  expect(screen.getByLabelText("Yıl")).toHaveValue("2024");
  expect(screen.getByLabelText("Tutar")).toHaveValue(50000);
  expect(onChange).toHaveBeenCalledWith([{ date: "2024-01-01", amount: 50000 }]);
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run components/TramerRows.test.tsx` → FAIL (`initial` prop yok / satır boş).

- [ ] **Step 3: TramerRows'a `initial` ekle** (mount'taki mevcut `onChange` efekti tohumlanan satırları kendiliğinden bildirir — ekstra bildirim kodu GEREKMEZ):

```tsx
// Tramer[] → Row[] (t paramı hidrasyonu). Gün bilgisi ayın 1'ine düşer —
// UI zaten ay/yıl topladığından kayıp yok.
function rowsFromTramers(initial: Tramer[] | undefined): Row[] {
  if (!initial?.length) return [];
  return initial.map((t, i) => ({
    id: i,
    month: String(Number(t.date.slice(5, 7))),
    year: t.date.slice(0, 4),
    amount: String(t.amount),
  }));
}

export function TramerRows({
  vehicleYear,
  onChange,
  initial,
}: {
  vehicleYear: number | null;
  onChange: (tramers: Tramer[]) => void;
  initial?: Tramer[];
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsFromTramers(initial));
  const nextId = useRef(initial?.length ?? 0);
  // ... geri kalanı aynen
```

- [ ] **Step 4: Geçtiğini gör** — `npx vitest run components/TramerRows.test.tsx` → PASS.

- [ ] **Step 5: Kırmızı test — VehicleCalculator + leaf sayfa** (`components/VehicleCalculator.test.tsx`'e ekle; mevcut mock düzenine uy):

```tsx
it("initialTramers seed the tramer rows and the share URL", () => {
  render(<VehicleCalculator year={2020} brand={brand} model={model} priceHistory={[]}
    initialTramers={[{ date: "2024-01-01", amount: 50000 }]} />);
  expect(screen.getByLabelText("Tutar")).toHaveValue(50000);
});
```

- [ ] **Step 6: Kırıldığını gör, sonra implement et.** `VehicleCalculator`:

```tsx
import { serializeTramerParams } from "@/lib/share";

interface VehicleCalculatorProps {
  year: number;
  brand: BrandProp;
  model: ModelProp;
  priceHistory?: MonthPrice[];
  initialTramers?: Tramer[];
}

export function VehicleCalculator({ year, brand, model, priceHistory, initialTramers }: VehicleCalculatorProps) {
  const [tramers, setTramers] = useState<Tramer[]>(initialTramers ?? []);
  // ... mevcut kod ...

  // URL'i tramer durumuyla senkron tut: "Linki kopyala" = adres çubuğu,
  // yenilemede sonuç kaybolmaz. (replaceState — history kirletilmez.)
  useEffect(() => {
    const qs = serializeTramerParams(tramers);
    window.history.replaceState(null, "", `/hesapla/${year}/${brand.slug}/${model.slug}${qs ? `?${qs}` : ""}`);
  }, [tramers, year, brand.slug, model.slug]);
```

  ve `TramerRows` çağrısına `initial={initialTramers}` ekle.

  Leaf `page.tsx` — `Page` imzasına searchParams ekle, parse edip geçir:

```tsx
export default async function Page({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { year, brand, model } = await params;
  const sp = await searchParams;
  const initialTramers = parseTramerParams(sp.t);
  // ... mevcut kod ...
  <VehicleCalculator year={v.year} brand={v.brand} model={v.model}
    priceHistory={priceHistory} initialTramers={initialTramers} />
```

  `app/hesapla/page.tsx` — mevcut replaceState efektini genişlet:

```tsx
import { serializeTramerParams } from "@/lib/share";
// ...
useEffect(() => {
  const { year, brandSlug, modelSlug } = vehicle;
  if (year && brandSlug && modelSlug) {
    const qs = serializeTramerParams(tramers);
    window.history.replaceState(null, "", `/hesapla/${year}/${brandSlug}/${modelSlug}${qs ? `?${qs}` : ""}`);
  } else if (window.location.pathname !== "/hesapla") {
    window.history.replaceState(null, "", "/hesapla");
  }
}, [vehicle, tramers]);
```

- [ ] **Step 7: Geçtiğini gör + tüm paket** — `npm test` → hepsi PASS (jsdom `history.replaceState` destekler; leaf page testi `searchParams` verilmeyen çağrılarla kırılırsa çağrılara `searchParams: Promise.resolve({})` ekle).

- [ ] **Step 8: Dev'de uçtan uca akışı GÖZLE** (verify ruhu):

```bash
PORT=3101 npm run dev &
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3101/hesapla/2020/alfa-romeo/giulia-2-0-200-sprint-rwd-at?t=2024-01-15:50000"   # 200
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --hide-scrollbars \
  --screenshot=/tmp/hydration.png --window-size=1280,900 --virtual-time-budget=12000 \
  "http://localhost:3101/hesapla/2020/alfa-romeo/giulia-2-0-200-sprint-rwd-at?t=2024-01-15:50000"
# /tmp/hydration.png'yi AÇ ve BAK: tramer satırı dolu (Ocak/2024/50000), tramerli değer + ShareActions görünüyor,
# adres çubuğu davranışı için ekranda hata yok.
kill %1
```

- [ ] **Step 9: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add components/TramerRows.tsx components/TramerRows.test.tsx components/VehicleCalculator.tsx components/VehicleCalculator.test.tsx "app/hesapla/[year]/[brand]/[model]/page.tsx" app/hesapla/page.tsx
git commit -m "feat(share): t paramından hidrasyon + URL-durum senkronu — link aynı sonucu açar"
```

---

### Task 8: Preview (gerçek Worker) doğrulaması + ROADMAP

**Files:**

- Modify: `ROADMAP.md` (Paylaş/Kaydet → tamamlananlara, Faz B notuyla)

- [ ] **Step 1: Worker'da gerçek Satori render'ı doğrula:**

```bash
npm run build && npx opennextjs-cloudflare preview &
# hazır olunca (:8787):
curl -s -o /tmp/og-worker.png -w "%{http_code} %{content_type} %{size_download}B\n" \
  "http://localhost:8787/api/og?year=2020&brand=alfa-romeo&model=giulia-2-0-200-sprint-rwd-at&t=2024-01-15:50000"
# Beklenen: 200 image/png. PNG'yi AÇ ve BAK (font, Türkçe karakterler, değerler).
curl -s "http://localhost:8787/hesapla/2020/alfa-romeo/giulia-2-0-200-sprint-rwd-at?t=2024-01-15:50000" | grep -o '<meta property="og:image" content="[^"]*"'
# Beklenen: /api/og...t=... ; ikinci istekte cache hit (hızlı yanıt).
kill %1
```

- [ ] **Step 2: Worker bundle boyutunu raporla** — build çıktısındaki toplam/gzip boyutu not et; fontlar (~1.2MB kaynak) limit sorunu yaratıyorsa `Açık noktalar`daki subset planını uygula (pyftsubset latin-ext) — yaratmıyorsa dokunma.

- [ ] **Step 3: ROADMAP güncelle** — 🟢 "Paylaş / Kaydet" maddesini "✅ Son tamamlananlar"a taşı; "Faz B: Araç Bulucu liste görseli — ayrı spec" notunu 🟡 listeye ekle.

- [ ] **Step 4: Final kapı + commit**

```bash
npm run check
git add ROADMAP.md
git commit -m "docs(roadmap): Paylaş/Kaydet Faz A tamam — finder görseli Faz B olarak kaldı"
```
