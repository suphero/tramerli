# Paylaş / Kaydet Faz B — Finder Liste Görseli — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dört `/bul` preset sayfasına ilk-10 paylaşım görseli (`/api/og?preset=<slug>`), dinamik `og:image` ve Kopyala/İndir/Paylaş eylemleri ekle.

**Architecture:** Mevcut `/api/og` rotasına `preset` dalı eklenir (`getPreset` → `searchVehicles` top-10 → yeni `buildPresetCard` Satori şablonu; cache/font iskeleti ortak, cache match/put küçük yerel yardımcılara alınır). `ShareActions` davranışı generic `ShareActionsBase`'e iner; araç varyantı ince sarmalayıcı olur (mevcut testler DEĞİŞMEDEN geçer), `/bul` için ince `PresetShareActions` eklenir. `/bul/[slug]` metadata'sı og görselini bağlar.

**Tech Stack:** Faz A altyapısı (next/og ImageResponse + vendored IBM Plex, Workers Cache), React 19, Vitest + RTL.

**Spec:** `docs/superpowers/specs/2026-07-02-paylas-kaydet-faz-b-design.md` — gereksinim kaynağı.

## Global Constraints

- Bilinmeyen `preset` slug → **404** (400 değil); boş satır listesi → **404** (asla yarım/boş kart).
- Reel renk kuralı: işaret→renk FinderResultList'le aynı, tonlar koyu zemine uyarlı: pozitif `#34D399`, negatif `#F87171`.
- Başlıklar `toLocaleUpperCase("tr-TR")` (CSS uppercase YASAK — Faz A İ dersi).
- `openGraph` alanları elle taşınır: `siteName: SITE_NAME, locale: "tr_TR", type: "website"` (Next merge bütün değiştirir — Faz A dersi).
- `ShareActionsBase` refactor'u DAVRANIŞ DEĞİŞTİRMEZ — mevcut `components/ShareActions.test.tsx` testleri tek karakter değişmeden geçmeli.
- Kullanıcı metinleri Türkçe; para `formatCurrency`, imzalı oran `formatSignedPercent`, dönem `formatPeriod` (`lib/format.ts`).
- Her task sonunda: ilgili testler + `npm run lint` + `npm run typecheck` yeşil → commit (`Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` footer).
- TDD: önce kırmızı test, koşup kırıldığını GÖR, sonra minimal implementasyon.

---

### Task 1: `lib/og/preset-card.tsx` — saf liste şablonu

**Files:**
- Create: `lib/og/preset-card.tsx`
- Create: `lib/og/preset-card.test.tsx`

**Interfaces:**
- Produces: `buildPresetCard(props: PresetCardProps): ReactElement`;
  `type PresetCardProps = { title: string; axis: "reel" | "fiyat"; rows: PresetCardRow[]; stampLabel: string }`;
  `type PresetCardRow = { rank: number; label: string; price: number; realChange: number }`.
  Satori kısıtı: her kapsayıcı `display:"flex"`, stiller inline, Tailwind YOK, dosyada next/og importu YOK.

- [ ] **Step 1: Kırmızı testleri yaz** — `lib/og/preset-card.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildPresetCard, type PresetCardRow } from "@/lib/og/preset-card";

const rows: PresetCardRow[] = Array.from({ length: 10 }, (_, i) => ({
  rank: i + 1,
  label: `202${i % 10} MARKA MODEL ${i + 1}`,
  price: 1_000_000 + i * 10_000,
  realChange: i % 2 === 0 ? 0.096 : -0.007,
}));

describe("buildPresetCard", () => {
  it("renders tr-TR uppercased title, brand chrome and the stamp", () => {
    const html = renderToStaticMarkup(
      buildPresetCard({ title: "Reel değerini en iyi koruyan araçlar", axis: "reel", rows, stampLabel: "Kaynak: TSB kasko + genel TÜFE · Mayıs 2025 → Mayıs 2026" })
    );
    expect(html).toContain("REEL DEĞERİNİ EN İYİ KORUYAN ARAÇLAR"); // dotted İ
    expect(html).toContain("tramerli.com");
    expect(html).toContain("Kaynak: TSB kasko + genel TÜFE · Mayıs 2025 → Mayıs 2026");
  });
  it("reel axis shows signed real % per row; fiyat axis shows currency", () => {
    const reel = renderToStaticMarkup(buildPresetCard({ title: "x", axis: "reel", rows, stampLabel: "s" }));
    expect(reel).toContain("reel +%9,6");
    expect(reel).toContain("reel −%0,7");
    expect(reel).not.toContain("₺1.000.000");
    const fiyat = renderToStaticMarkup(buildPresetCard({ title: "x", axis: "fiyat", rows, stampLabel: "s" }));
    expect(fiyat).toContain("₺1.000.000");
    expect(fiyat).not.toContain("reel +");
  });
  it("caps at 10 rows defensively", () => {
    const many = [...rows, { rank: 11, label: "TAŞAN ARAÇ", price: 1, realChange: 0 }];
    const html = renderToStaticMarkup(buildPresetCard({ title: "x", axis: "fiyat", rows: many, stampLabel: "s" }));
    expect(html).not.toContain("TAŞAN ARAÇ");
  });
  it("truncates overlong labels with an ellipsis", () => {
    const long = [{ rank: 1, label: "A".repeat(60), price: 1, realChange: 0 }];
    const html = renderToStaticMarkup(buildPresetCard({ title: "x", axis: "fiyat", rows: long, stampLabel: "s" }));
    expect(html).toContain("A".repeat(44) + "…");
    expect(html).not.toContain("A".repeat(45));
  });
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run lib/og/preset-card.test.tsx` → FAIL (modül yok).

- [ ] **Step 3: Şablonu yaz** — `lib/og/preset-card.tsx`:

```tsx
import type { ReactElement } from "react";
import { formatCurrency, formatSignedPercent } from "@/lib/format";

export type PresetCardRow = { rank: number; label: string; price: number; realChange: number };
export type PresetCardProps = {
  title: string;
  axis: "reel" | "fiyat";
  rows: PresetCardRow[];
  stampLabel: string;
};

const MAX_ROWS = 10;
// Satori'de text-overflow yok — etiket karakterle kırpılır.
const MAX_LABEL = 44;

// Satori şablonu: inline stil + her kapsayıcıda display:flex.
// Yükseklik bütçesi (630px): 40 üst pad + 34 wordmark + 14 + 40 başlık + 12 +
// 10×40 satır + ~38 damga + 32 alt pad ≈ 610.
export function buildPresetCard(p: PresetCardProps): ReactElement {
  const rows = p.rows.slice(0, MAX_ROWS);
  return (
    <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", backgroundColor: "#0A1D33", color: "#fff", padding: "40px 72px 32px", fontFamily: "IBM Plex Sans" }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 28, fontWeight: 700 }}>
        <span>Tramer</span><span style={{ color: "#C2912F" }}>li</span>
        <span style={{ marginLeft: "auto", fontSize: 20, fontWeight: 400, color: "#7E8DA3" }}>tramerli.com</span>
      </div>
      {/* CSS uppercase locale-bilmez (İ→I); Türkçe büyük harf JS'te. */}
      <div style={{ display: "flex", marginTop: 14, fontSize: 34, fontWeight: 700, letterSpacing: 0.5 }}>
        {p.title.toLocaleUpperCase("tr-TR")}
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, marginTop: 12 }}>
        {rows.map((r) => (
          <div key={r.rank} style={{ display: "flex", alignItems: "center", fontSize: 22, height: 40 }}>
            <span style={{ display: "flex", width: 44, color: "#C2912F", fontWeight: 700 }}>{r.rank}</span>
            <span style={{ display: "flex", flexGrow: 1, color: "#B9C6D8" }}>
              {r.label.length > MAX_LABEL ? `${r.label.slice(0, MAX_LABEL)}…` : r.label}
            </span>
            {p.axis === "reel" ? (
              // İşaret→renk kuralı FinderResultList ile aynı; tonlar koyu zemine uyarlı.
              <span style={{ display: "flex", fontWeight: 700, color: r.realChange < 0 ? "#F87171" : "#34D399" }}>
                reel {formatSignedPercent(r.realChange)}
              </span>
            ) : (
              <span style={{ display: "flex", fontWeight: 700, color: "#fff" }}>{formatCurrency(r.price)}</span>
            )}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", fontSize: 18, color: "#7E8DA3", borderTop: "1px solid rgba(159,176,198,.25)", paddingTop: 16 }}>
        {p.stampLabel}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Geçtiğini gör** — `npx vitest run lib/og/preset-card.test.tsx` → PASS.

- [ ] **Step 5: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add lib/og/preset-card.tsx lib/og/preset-card.test.tsx
git commit -m "feat(og): preset liste kartı Satori şablonu — reel/fiyat eksenli top-10"
```

---

### Task 2: `/api/og` preset dalı

**Files:**
- Modify: `app/api/og/route.tsx`
- Modify: `app/api/og/route.test.tsx`

**Interfaces:**
- Consumes: `buildPresetCard` (Task 1), `getPreset` (`@/lib/presets` — statik, mock'lanmaz),
  `searchVehicles(params): Promise<FinderRow[]>` (`@/lib/catalog`; `FinderRow` alanları:
  `year, brand:{code,name,slug}, model:{code,name,slug}, current_price, nominal_change,
  real_change, start_price, end_period, start_period`), `formatPeriod` (`@/lib/format`).
- Produces: `GET /api/og?preset=<slug>` → 200 `image/png` | 404. `preset` paramı varken araç
  paramları yok sayılır; araç dalı davranışı DEĞİŞMEZ.

- [ ] **Step 1: Kırmızı testleri yaz** — `app/api/og/route.test.tsx`'e ekle. Mevcut
  `vi.mock("@/lib/catalog", () => ({ getVehicle: vi.fn() }))` factory'sine `searchVehicles: vi.fn()`
  ekle (getVehicle mock'ları aynen kalır), import satırına `searchVehicles`'ı ekle ve dosya
  sonuna yeni describe:

```tsx
const FINDER_ROWS = Array.from({ length: 10 }, (_, i) => ({
  year: 2020,
  brand: { code: 3, name: "ALFA ROMEO", slug: "alfa-romeo" },
  model: { code: 1000 + i, name: `MODEL ${i + 1}`, slug: `model-${i + 1}` },
  current_price: 1_000_000 + i,
  nominal_change: 0.4, real_change: 0.05, start_price: 900_000,
  end_period: 202606, start_period: 202506,
}));

describe("og route preset branch", () => {
  beforeEach(() => {
    vi.mocked(searchVehicles).mockReset().mockResolvedValue(FINDER_ROWS);
  });
  it("404 for an unknown preset slug — no data fetch", async () => {
    const res = await get("?preset=olmayan-liste");
    expect(res.status).toBe(404);
    expect(searchVehicles).not.toHaveBeenCalled();
  });
  it("404 when the preset has no rows", async () => {
    vi.mocked(searchVehicles).mockResolvedValueOnce([]);
    const res = await get("?preset=reel-degerini-koruyan-araclar");
    expect(res.status).toBe(404);
  });
  it("200 image/png with the preset's sort passed through, top 10", async () => {
    const res = await get("?preset=reel-degerini-koruyan-araclar");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(searchVehicles).toHaveBeenCalledWith({ sort: "retention_desc", limit: 10, offset: 0 });
  });
  it("preset param wins: vehicle params are ignored, getVehicle never called", async () => {
    const res = await get("?preset=en-yuksek-degerli-araclar&year=2020&brand=x&model=y");
    expect(res.status).toBe(200);
    expect(getVehicle).not.toHaveBeenCalled();
    expect(searchVehicles).toHaveBeenCalledWith({ sort: "price_desc", limit: 10, offset: 0 });
  });
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run app/api/og/route.test.tsx` → yeni 4 test FAIL
  (mevcut testler geçmeye devam etmeli).

- [ ] **Step 3: Rotayı genişlet** — `app/api/og/route.tsx`. İmport'lara ekle:

```tsx
import { getPreset } from "@/lib/presets";
import { searchVehicles } from "@/lib/catalog";
import { buildPresetCard } from "@/lib/og/preset-card";
import { formatPeriod } from "@/lib/format";
```

(`formatMonthYear, isPriceStale` importu `formatMonthYear, formatPeriod, isPriceStale` olur.)
Cache match/put'u iki dalın paylaşacağı yerel yardımcılara çıkar (davranış birebir):

```tsx
async function cacheMatch(u: URL): Promise<Response | null> {
  const cache = getCache();
  if (!cache) return null;
  try { return (await cache.match(new Request(u.toString()))) ?? null; } catch { return null; }
}

async function cachePut(u: URL, res: Response): Promise<void> {
  const cache = getCache();
  if (!cache) return;
  try { await cache.put(new Request(u.toString()), res.clone()); } catch { /* best-effort */ }
}
```

Araç dalındaki mevcut cache bloklarını bu yardımcılarla değiştir
(`const hit = await cacheMatch(u); if (hit) return hit;` ve sonda `await cachePut(u, res);`).
`GET`'in başına preset dalını ekle:

```tsx
export async function GET(req: Request) {
  const u = new URL(req.url);
  const presetSlug = u.searchParams.get("preset");
  if (presetSlug !== null) return presetImage(u, presetSlug);
  // ... mevcut araç akışı aynen devam ...
```

Dosyaya preset üreticisini ekle:

```tsx
// Preset dalı: /bul listelerinin ilk 10 satırından kaynak-damgalı liste kartı.
// Bilinmeyen slug ve boş liste 404 — asla yarım kart üretilmez.
async function presetImage(u: URL, slug: string): Promise<Response> {
  const preset = getPreset(slug);
  if (!preset) return NextResponse.json({ error: "unknown preset" }, { status: 404 });

  const hit = await cacheMatch(u);
  if (hit) return hit;

  const rows = await searchVehicles({ sort: preset.sort, limit: 10, offset: 0 });
  if (rows.length === 0) return NextResponse.json({ error: "no rows" }, { status: 404 });

  const stampLabel =
    preset.axis === "reel"
      ? `Kaynak: TSB kasko + genel TÜFE · ${formatPeriod(rows[0].start_period)} → ${formatPeriod(rows[0].end_period)}`
      : `Kaynak: TSB Kasko Değer Listesi · ${formatPeriod(rows[0].end_period)}`;

  const res = new ImageResponse(
    buildPresetCard({
      title: preset.h1,
      axis: preset.axis,
      rows: rows.map((r, i) => ({
        rank: i + 1,
        label: `${r.year} ${r.brand.name} ${r.model.name}`,
        price: r.current_price,
        realChange: r.real_change,
      })),
      stampLabel,
    }),
    {
      width: 1200, height: 630, fonts: ogFonts(),
      headers: { "Cache-Control": `public, max-age=${OG_TTL_SECONDS}` },
    }
  );
  await cachePut(u, res);
  return res;
}
```

- [ ] **Step 4: Geçtiğini gör** — `npx vitest run app/api/og/route.test.tsx` → TÜMÜ PASS
  (araç dalı testleri dahil — cache yardımcıları davranışı değiştirmemeli).

- [ ] **Step 5: Dev'de gerçek render** (lokal D1 dolu):

```bash
PORT=3101 npm run dev &   # hazır olunca:
curl -s -o /tmp/og-preset.png -w "%{http_code} %{content_type} %{size_download}B\n" \
  "http://localhost:3101/api/og?preset=reel-degerini-koruyan-araclar"
# Beklenen: 200 image/png. PNG'yi AÇ ve BAK: 10 satır sığıyor mu, reel % renkleri
# (yeşil/kırmızı) okunur mu, başlıkta noktalı İ, damga penceresi doğru mu?
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3101/api/og?preset=yok"   # 404
lsof -ti :3101 | xargs kill
```

- [ ] **Step 6: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add app/api/og/
git commit -m "feat(og): /api/og preset dalı — finder top-10 liste görseli"
```

---

### Task 3: `ShareActionsBase` ayrıştırması + `PresetShareActions` + `trackShareList`

**Files:**
- Modify: `components/ShareActions.tsx`
- Create: `components/PresetShareActions.tsx`
- Create: `components/PresetShareActions.test.tsx`
- Modify: `lib/analytics.ts`

**Interfaces:**
- Produces: `ShareActionsBase({ sharePath, ogPath, fileName, shareTitle, onTrack }: { sharePath: string; ogPath: string; fileName: string; shareTitle: string; onTrack: (kind: "link" | "image" | "native") => void })` (aynı dosyadan export);
  `ShareActions` mevcut imzasıyla AYNEN kalır (dış tüketiciler değişmez);
  `PresetShareActions({ slug, title }: { slug: string; title: string })`;
  `trackShareList(kind: "link" | "image" | "native", slug: string): void`.
- KIRMIZI ÇİZGİ: `components/ShareActions.test.tsx` DEĞİŞTİRİLMEZ ve geçmeye devam eder —
  refactor'un davranış korunumu kanıtı budur.

- [ ] **Step 1: Kırmızı test** — `components/PresetShareActions.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect, vi, afterEach } from "vitest";
import { PresetShareActions } from "@/components/PresetShareActions";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("copies the clean /bul list URL", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  render(<PresetShareActions slug="reel-degerini-koruyan-araclar" title="Reel değerini en iyi koruyan araçlar" />);
  await userEvent.click(screen.getByRole("button", { name: /linki kopyala/i }));
  expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/bul\/reel-degerini-koruyan-araclar$/));
});

it("downloads the preset og image with the slug-based filename", async () => {
  const blob = new Blob(["png"], { type: "image/png" });
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });
  vi.stubGlobal("fetch", fetchMock);
  const origCreate = URL.createObjectURL, origRevoke = URL.revokeObjectURL;
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  try {
    render(<PresetShareActions slug="en-yuksek-degerli-araclar" title="En yüksek değerli araçlar" />);
    await userEvent.click(screen.getByRole("button", { name: /görseli indir/i }));
    expect(fetchMock).toHaveBeenCalledWith("/api/og?preset=en-yuksek-degerli-araclar");
  } finally {
    URL.createObjectURL = origCreate; URL.revokeObjectURL = origRevoke;
  }
});
```

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run components/PresetShareActions.test.tsx` → FAIL (modül yok).

- [ ] **Step 3: `trackShareList` ekle** — `lib/analytics.ts` sonuna:

```ts
// Finder liste paylaşımı — aynı share_* event adları, içerik list_slug ile ayrışır. PII yok.
export function trackShareList(
  kind: "link" | "image" | "native",
  slug: string,
): void {
  if (!process.env.NEXT_PUBLIC_GA_ID) return;
  sendGAEvent("event", `share_${kind}`, { list_slug: slug });
}
```

- [ ] **Step 4: `ShareActions.tsx`'i ayrıştır.** Mevcut `ShareActions` gövdesinin TAMAMI
  (`copied`/`downloadError` state'leri, `useSyncExternalStore` canNative bloğu ve modül-üstü
  `subscribeNever`/`getServerCanNativeSnapshot`/`getCanNativeSnapshot` yardımcıları aynen kalır,
  `copyLink`/`downloadImage`/`shareNative` fonksiyonları ve JSX) `ShareActionsBase`'e taşınır.
  Taşırken yapılacak İKAMELERİN TAM LİSTESİ (başka hiçbir satır değişmez):
  1. `const qs = serializeTramerParams(tramers);` ve `const sharePath/ogPath/fileName/labels = …`
     satırları Base'den SİLİNİR (bunlar sarmalayıcıya iner; `sharePath/ogPath/fileName/shareTitle`
     artık prop).
  2. `trackShare("link", labels)` → `onTrack("link")`;
     `trackShare("image", labels)` → `onTrack("image")`;
     `trackShare("native", labels)` → `onTrack("native")`.
  3. `shareNative` içindeki `` title: `${year} ${brandName ?? ""} ${modelName ?? ""} — Tramerli değeri`, ``
     → `title: shareTitle,`.
  4. `import { trackShare } from "@/lib/analytics";` Base'in dosyasında KALIR (araç sarmalayıcısı
     kullanıyor); `type { Tramer }` ve `serializeTramerParams` importları da kalır (sarmalayıcı için).
  Base imzası ve araç sarmalayıcısı:

```tsx
type BaseProps = {
  sharePath: string;
  ogPath: string;
  fileName: string;
  shareTitle: string;
  onTrack: (kind: "link" | "image" | "native") => void;
};

/** Paylaşım davranışının tamamı (pano fallback zinciri, ertelenmiş revoke'lu
 *  indirme, canShare-kapılı native) — içerikten bağımsız. */
export function ShareActionsBase({ sharePath, ogPath, fileName, shareTitle, onTrack }: BaseProps) {
  // (taşınan gövde — yukarıdaki 4 ikame dışında bire bir aynı)
}

/** Sonucun ALTINDA yaşar (cevap-önce). Araç varyantı — mevcut imza korunur. */
export function ShareActions({ year, brandSlug, modelSlug, brandName, modelName, tramers }: Props) {
  const qs = serializeTramerParams(tramers);
  const labels = { year, brand: brandName, model: modelName, tramerCount: tramers.length };
  return (
    <ShareActionsBase
      sharePath={`/hesapla/${year}/${brandSlug}/${modelSlug}${qs ? `?${qs}` : ""}`}
      ogPath={`/api/og?year=${year}&brand=${brandSlug}&model=${modelSlug}${qs ? `&${qs}` : ""}`}
      fileName={`tramerli-${modelSlug}-${year}.png`}
      shareTitle={`${year} ${brandName ?? ""} ${modelName ?? ""} — Tramerli değeri`}
      onTrack={(k) => trackShare(k, labels)}
    />
  );
}
```

`components/PresetShareActions.tsx`:

```tsx
"use client";

import { ShareActionsBase } from "@/components/ShareActions";
import { trackShareList } from "@/lib/analytics";

/** Finder liste varyantı: temiz /bul URL'i + preset og görseli. */
export function PresetShareActions({ slug, title }: { slug: string; title: string }) {
  return (
    <ShareActionsBase
      sharePath={`/bul/${slug}`}
      ogPath={`/api/og?preset=${slug}`}
      fileName={`tramerli-${slug}.png`}
      shareTitle={`${title} — Tramerli`}
      onTrack={(k) => trackShareList(k, slug)}
    />
  );
}
```

- [ ] **Step 5: Geçtiğini gör** — `npx vitest run components/PresetShareActions.test.tsx components/ShareActions.test.tsx`
  → hepsi PASS; `git diff --stat components/ShareActions.test.tsx` → **boş** (dosyaya dokunulmadı kanıtı).

- [ ] **Step 6: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add components/ShareActions.tsx components/PresetShareActions.tsx components/PresetShareActions.test.tsx lib/analytics.ts
git commit -m "refactor(share): davranış ShareActionsBase'e — PresetShareActions + trackShareList"
```

---

### Task 4: `/bul/[slug]` metadata + paylaşım eylemleri

**Files:**
- Modify: `app/bul/[slug]/page.tsx`
- Modify: `app/bul/[slug]/page.test.tsx`

**Interfaces:**
- Consumes: `PresetShareActions` (Task 3), `/api/og?preset=` URL şeması (Task 2),
  `SITE_NAME` (`@/lib/site`).

- [ ] **Step 1: Kırmızı testler** — `app/bul/[slug]/page.test.tsx`. Metadata testlerine ekle:

```tsx
it("sets the dynamic preset og image with inherited og fields", async () => {
  const md = await generateMetadata({
    params: Promise.resolve({ slug: "reel-degerini-koruyan-araclar" }),
  });
  const og = (md.openGraph?.images as { url: string }[])[0];
  expect(og.url).toBe("/api/og?preset=reel-degerini-koruyan-araclar");
  expect(md.openGraph?.siteName).toBe("Tramerli");
  expect(md.openGraph?.locale).toBe("tr_TR");
  expect((md.twitter as { card?: string })?.card).toBe("summary_large_image");
});
```

Sayfa render testi için dosyaya mock + test ekle (Page, `searchVehicles`'ı `@/lib/catalog`'dan
çağırır — leaf sayfa test desenindeki gibi mock'lanır):

```tsx
import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
vi.mock("@/lib/catalog", () => ({
  searchVehicles: vi.fn().mockResolvedValue([
    {
      year: 2020,
      brand: { code: 3, name: "ALFA ROMEO", slug: "alfa-romeo" },
      model: { code: 1026, name: "GIULIA", slug: "giulia" },
      current_price: 2_500_000, nominal_change: 0.4, real_change: 0.05,
      start_price: 2_000_000, end_period: 202606, start_period: 202506,
    },
  ]),
}));
import Page from "./page";

it("renders the share actions below the list", async () => {
  const ui = await Page({ params: Promise.resolve({ slug: "reel-degerini-koruyan-araclar" }) });
  render(ui);
  expect(screen.getByRole("button", { name: /linki kopyala/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /görseli indir/i })).toBeInTheDocument();
});
```

(NOT: `vi.mock` çağrıları hoist edilir — dosyanın en üstünde, `generateMetadata`/`Page`
importlarından ÖNCE durmalı. Mevcut metadata testleri `searchVehicles` mock'undan etkilenmez;
`generateMetadata` veri çekmez.)

- [ ] **Step 2: Kırıldığını gör** — `npx vitest run "app/bul/[slug]/page.test.tsx"` → yeni testler FAIL.

- [ ] **Step 3: Sayfayı güncelle** — `app/bul/[slug]/page.tsx`:
  - Import'lara: `import { PresetShareActions } from "@/components/PresetShareActions";` ve
    `SITE_URL` importunun yanına `SITE_NAME`.
  - `generateMetadata` dönüşü:

```tsx
  const ogUrl = `/api/og?preset=${slug}`;
  return {
    title: preset.title,
    description: preset.description,
    alternates: { canonical: `/bul/${slug}` },
    // Next merge openGraph'ı bütün değiştirir — kalıtım alanları elle taşınır (Faz A dersi).
    openGraph: {
      siteName: SITE_NAME,
      locale: "tr_TR",
      type: "website",
      url: `/bul/${slug}`,
      images: [{ url: ogUrl, width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", images: [ogUrl] },
  };
```

  - JSX'te `<FinderResults …/>` ile "Tüm listeler" paragrafının ARASINA:

```tsx
      <PresetShareActions slug={slug} title={preset.h1} />
```

- [ ] **Step 4: Geçtiğini gör** — `npx vitest run "app/bul/[slug]/page.test.tsx"` → PASS.

- [ ] **Step 5: Dev'de meta + sayfa doğrulaması:**

```bash
PORT=3101 npm run dev &
curl -s "http://localhost:3101/bul/reel-degerini-koruyan-araclar" | grep -o '<meta property="og:image" content="[^"]*"'
# Beklenen: /api/og?preset=reel-degerini-koruyan-araclar (tek og:image)
curl -s "http://localhost:3101/bul/reel-degerini-koruyan-araclar" | grep -c "Linki kopyala"   # >=1
lsof -ti :3101 | xargs kill
```

- [ ] **Step 6: Kapı + commit**

```bash
npm test && npm run lint && npm run typecheck
git add "app/bul/[slug]/page.tsx" "app/bul/[slug]/page.test.tsx"
git commit -m "feat(bul): preset sayfalarında dinamik og:image + paylaşım eylemleri"
```

---

### Task 5: Preview (gerçek Worker) doğrulaması + ROADMAP

**Files:**

- Modify: `ROADMAP.md` (Faz B → tamamlananlara)

- [ ] **Step 1: Worker'da preset render doğrula:**

```bash
npm run build && npx opennextjs-cloudflare preview &
# hazır olunca (:8787):
curl -s -o .superpowers/sdd/og-preset-worker.png -w "%{http_code} %{content_type} %{size_download}B\n" \
  "http://localhost:8787/api/og?preset=reel-degerini-koruyan-araclar"
# Beklenen: 200 image/png. PNG'yi AÇ ve BAK (görsel checkpoint): 10 satır sığıyor ve
# okunur mu, reel yeşil/kırmızı tonları navy üstünde net mi, damga penceresi doğru mu?
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8787/api/og?preset=en-dusuk-degerli-araclar"   # 200 (fiyat ekseni)
curl -s "http://localhost:8787/bul/reel-degerini-koruyan-araclar" | grep -o '<meta property="og:image" content="[^"]*"'
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8787/api/og?preset=yok"   # 404
lsof -ti :8787 | xargs kill
```

- [ ] **Step 2: Sığmazsa** (görsel checkpoint kararı): `lib/og/preset-card.tsx`'te `MAX_ROWS`'u
  8'e düşür, satır `height`'ını 46'ya çıkar, testteki cap beklentisini güncelle — TEK sabit
  değişikliği; başka yerleşim oynaması yapma. Sığıyorsa bu adımı atla.

- [ ] **Step 3: ROADMAP güncelle** — 🟡 listedeki "Paylaş/Kaydet Faz B" maddesini
  "✅ Son tamamlananlar"a taşı (tek kompakt bullet: 4 preset'e top-10 og görseli +
  paylaşım eylemleri; /api/og preset modu). 🟢 boş-katman notu aynen kalır.

- [ ] **Step 4: Final kapı + commit**

```bash
npm run check
git add ROADMAP.md
git commit -m "docs(roadmap): Paylaş/Kaydet Faz B tamam — finder listeleri paylaşılabilir"
```
