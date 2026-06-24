# Tramerli Landing + Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reskin the Tramerli frontend to the approved "warm paper + navy + copper" identity, move the calculator to `/hesapla`, add a landing page at `/`, and apply the approved user-friendly Turkish copy — all without changing calculation logic.

**Architecture:** Theme is driven by shadcn CSS variables in `app/globals.css`; overriding `:root` tokens reskins all existing components automatically (they already use `bg-background`/`border-input`/etc.). A serif display font (Fraunces) is added via `next/font` and exposed as a `font-serif` utility. Shared `SiteHeader`/`SiteFooter` live in `layout.tsx`. The calculator page moves to `app/hesapla/page.tsx`; `app/page.tsx` becomes the landing page composed of small section components.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Tailwind v4, shadcn/ui, next/font, Vitest + React Testing Library.

## Global Constraints

- Visual identity (direction C). Colors (hex, used as shadcn token values):
  - background `#f6f4ee`, card/popover `#fffdf8`, foreground `#1e293b`
  - primary `#1e3a5f`, primary-foreground `#ffffff`, dark navy (manual) `#152b46`
  - secondary/muted surface `#efeadd`, secondary-foreground `#1e3a5f`, muted-foreground `#8a8170`
  - accent surface `#fbf3e6`, accent-foreground / copper `#b4762a`; copper-on-dark button `#d8a24a`
  - border `#e7e1d4`, input `#e2dccd`, ring `#1e3a5f`
- Serif (Fraunces via next/font) for display headings + the big result amount; sans for UI/body.
- Routes: `/` = landing; `/hesapla` = calculator. Nav "Hesapla" and all CTAs link to `/hesapla`.
- Calculation logic, API client, cascade behavior, and the prior final-review fixes MUST NOT change.
- Turkish copy is the approved wording (verbatim strings are in each task below). Visual reference mockups: `.superpowers/brainstorm/89445-1782319653/content/{visual-style,landing-v2,hesapla-v3}.html`.
- `npm test` and `npm run build` must stay green; final Docker e2e verifies both routes.

---

### Task 1: Theme tokens + serif font + metadata

**Files:**
- Modify: `app/globals.css` (`:root` color tokens, add `--font-serif` to `@theme inline`)
- Modify: `app/layout.tsx` (add Fraunces font, metadata)

**Interfaces:**
- Consumes: nothing.
- Produces: the reskinned theme + a `font-serif` utility + updated metadata. No new exports.

- [ ] **Step 1: Override the `:root` color tokens in `app/globals.css`**

Replace the color values inside the `:root { … }` block (the block that currently starts `--background: oklch(1 0 0);`) with the direction-C palette. Replace these specific lines (leave `--chart-*`, `--radius`, `--sidebar-*` as they are except where listed):
```css
  --background: #f6f4ee;
  --foreground: #1e293b;
  --card: #fffdf8;
  --card-foreground: #1e293b;
  --popover: #fffdf8;
  --popover-foreground: #1e293b;
  --primary: #1e3a5f;
  --primary-foreground: #ffffff;
  --secondary: #efeadd;
  --secondary-foreground: #1e3a5f;
  --muted: #efeadd;
  --muted-foreground: #8a8170;
  --accent: #fbf3e6;
  --accent-foreground: #b4762a;
  --destructive: oklch(0.577 0.245 27.325);
  --border: #e7e1d4;
  --input: #e2dccd;
  --ring: #1e3a5f;
  --radius: 0.75rem;
```

- [ ] **Step 2: Expose a serif font token**

In `app/globals.css`, inside the `@theme inline { … }` block, change the heading line and add a serif line. Find `--font-heading: var(--font-sans);` and replace that single line with:
```css
  --font-serif: var(--font-fraunces);
  --font-heading: var(--font-fraunces);
```

- [ ] **Step 3: Add Fraunces + metadata in `app/layout.tsx`**

Replace the whole file with:
```tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono, Fraunces } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://tramerli.com"),
  title: "Tramerli — Aracınız bugün ne eder?",
  description:
    "Aracınızın resmî TSB kasko değerinden tramer etkisini düşüp güncel değerini ücretsiz hesaplayın.",
  openGraph: {
    title: "Tramerli — Aracınız bugün ne eder?",
    description:
      "Tramer kaydınızı girin, aracınızın güncel kasko değerini saniyeler içinde görün.",
    url: "https://tramerli.com",
    siteName: "Tramerli",
    locale: "tr_TR",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="tr"
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
```

- [ ] **Step 4: Verify build + existing tests**

Run:
```bash
npm run build
npm test
```
Expected: build succeeds; all existing tests still pass (logic unchanged, only theme/metadata).

- [ ] **Step 5: Commit**

```bash
git add app/globals.css app/layout.tsx
git commit -m "feat: warm paper/navy/copper theme + serif display font + metadata"
```

---

### Task 2: SiteHeader + SiteFooter (in layout)

**Files:**
- Create: `components/SiteHeader.tsx`
- Create: `components/SiteFooter.tsx`
- Test: `components/SiteHeader.test.tsx`
- Modify: `app/layout.tsx` (wrap children with header/footer)

**Interfaces:**
- Consumes: `next/link`.
- Produces: `function SiteHeader(): JSX.Element`, `function SiteFooter(): JSX.Element`. Header shows "Tramerli" wordmark (links to `/`) and a "Hesapla" button linking to `/hesapla`. Footer shows "© 2026 Tramerli" and "tramerli.com".

- [ ] **Step 1: Write the failing test**

Create `components/SiteHeader.test.tsx`:
```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SiteHeader } from "@/components/SiteHeader";

describe("SiteHeader", () => {
  it("links the wordmark to / and Hesapla to /hesapla", () => {
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: /tramerli/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /hesapla/i })).toHaveAttribute("href", "/hesapla");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- components/SiteHeader.test.tsx`
Expected: FAIL — cannot resolve `@/components/SiteHeader`.

- [ ] **Step 3: Implement SiteHeader and SiteFooter**

Create `components/SiteHeader.tsx`:
```tsx
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="h-5 w-5 rounded-full bg-primary" />
          <span className="text-base font-bold tracking-tight">Tramerli</span>
        </Link>
        <Link
          href="/hesapla"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          Hesapla
        </Link>
      </div>
    </header>
  );
}
```

Create `components/SiteFooter.tsx`:
```tsx
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5 text-xs text-muted-foreground sm:px-6">
        <span>© 2026 Tramerli</span>
        <span>tramerli.com</span>
      </div>
    </footer>
  );
}
```

- [ ] **Step 4: Wire header/footer into `app/layout.tsx`**

In `app/layout.tsx`, add imports after the `import "./globals.css";` line:
```tsx
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
```
Then replace the `<body …>{children}</body>` line with:
```tsx
      <body className="min-h-full flex flex-col">
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
```

- [ ] **Step 5: Run tests + build**

Run:
```bash
npm test -- components/SiteHeader.test.tsx
npm run build
```
Expected: header test passes; build succeeds.

- [ ] **Step 6: Commit**

```bash
git add components/SiteHeader.tsx components/SiteFooter.tsx components/SiteHeader.test.tsx app/layout.tsx
git commit -m "feat: shared site header and footer"
```

---

### Task 3: Recopy the calculator components

**Files:**
- Modify: `components/VehicleSelect.tsx` (disabled placeholders)
- Modify: `components/TramerRows.tsx` (empty-state text)
- Modify: `components/ResultCard.tsx` (labels, serif amount, context + reference note)
- Modify: `components/ResultCard.test.tsx` (new label assertions)

**Interfaces:**
- Consumes: unchanged props.
- Produces: same component signatures; only visible copy/markup changes. `VehicleSelection`, `Tramer`, `CalcResult` unchanged.

- [ ] **Step 1: Update VehicleSelect placeholders**

In `components/VehicleSelect.tsx`, change the disabled-select placeholder option text:
- The Model select's first option: change `Model seçin` to `Önce marka seçin` when no brand chosen. Simplest: set the option text based on state. Replace the model `<option value="">Model seçin</option>` with:
```tsx
          <option value="">{brandCode === null ? "Önce marka seçin" : "Model seçin"}</option>
```
- The Year select's first option: replace `<option value="">Yıl seçin</option>` with:
```tsx
          <option value="">{modelCode === null ? "Önce model seçin" : "Yıl seçin"}</option>
```
(Leave the Marka option `Marka seçin` as-is. Do not change any logic, aria-labels, or the error handling.)

- [ ] **Step 2: Add the tramer empty-state to TramerRows**

In `components/TramerRows.tsx`, render an invitation when there are no rows. Immediately inside the returned top-level `<div className="space-y-4">`, before the `{rows.map(…)}`, add:
```tsx
      {rows.length === 0 && (
        <p className="rounded-md border border-dashed border-border px-4 py-3.5 text-center text-sm text-muted-foreground">
          Tramer kaydınız yoksa boş bırakın — yine de güncel kasko değerini görürsünüz.
        </p>
      )}
```
(Do not change row logic, toTramers, ids, or aria-labels.)

- [ ] **Step 3: Update ResultCard test for the new copy**

Replace `components/ResultCard.test.tsx` with:
```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultCard } from "@/components/ResultCard";

describe("ResultCard", () => {
  it("shows the tramerli value, the new labels and warnings", () => {
    render(
      <ResultCard
        result={{
          current_price: 513536,
          total_ratio: 0.2562,
          current_tramer: 131598,
          tramerli_value: 381938,
          warnings: ["tramer tarihi mevcut veriden eski"],
        }}
      />
    );
    expect(screen.getByText("Aracınızın tramerli değeri")).toBeInTheDocument();
    expect(screen.getByText(/381\.938/)).toBeInTheDocument();
    expect(screen.getByText("Tramersiz kasko değeri")).toBeInTheDocument();
    expect(screen.getByText("Düşülen tramer tutarı")).toBeInTheDocument();
    expect(screen.getByText(/25,6/)).toBeInTheDocument();
    expect(screen.getByText(/referans değerdir/i)).toBeInTheDocument();
    expect(screen.getByText(/mevcut veriden eski/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Run the test to verify it fails**

Run: `npm test -- components/ResultCard.test.tsx`
Expected: FAIL — current ResultCard uses old labels ("Tramerli değer", "Güncel kasko değeri", "Güncel tramer tutarı"), no reference note.

- [ ] **Step 5: Rewrite ResultCard**

Replace `components/ResultCard.tsx` with:
```tsx
import type { CalcResult } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ResultCard({ result }: { result: CalcResult }) {
  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Aracınızın tramerli değeri
          </p>
          <p className="font-serif text-4xl font-bold text-primary tracking-tight">
            {formatCurrency(result.tramerli_value)}
          </p>
          <p className="text-xs text-muted-foreground">
            Tramer etkisi düşülmüş güncel değer
          </p>
        </div>

        <dl className="text-sm">
          <div className="flex justify-between border-t border-border py-1.5">
            <dt className="text-muted-foreground">Tramersiz kasko değeri</dt>
            <dd className="font-semibold">{formatCurrency(result.current_price)}</dd>
          </div>
          <div className="flex justify-between border-t border-border py-1.5">
            <dt className="text-muted-foreground">Toplam tramer oranı</dt>
            <dd className="font-semibold text-accent-foreground">
              {formatPercent(result.total_ratio)}
            </dd>
          </div>
          <div className="flex justify-between border-t border-border py-1.5">
            <dt className="text-muted-foreground">Düşülen tramer tutarı</dt>
            <dd className="font-semibold">{formatCurrency(result.current_tramer)}</dd>
          </div>
        </dl>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Referans değerdir; aracın durumu ve pazarlığa göre piyasa fiyatı değişebilir.
        </p>

        {result.warnings && result.warnings.length > 0 && (
          <Alert>
            <AlertDescription>
              <ul className="list-disc pl-4">
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 6: Run tests + build**

Run:
```bash
npm test
npm run build
```
Expected: all tests pass (ResultCard now matches new labels; VehicleSelect/TramerRows tests still green since aria-labels unchanged).

- [ ] **Step 7: Commit**

```bash
git add components/VehicleSelect.tsx components/TramerRows.tsx components/ResultCard.tsx components/ResultCard.test.tsx
git commit -m "feat: user-friendly copy + serif result amount in calculator components"
```

---

### Task 4: Move the calculator to `/hesapla`

**Files:**
- Create: `app/hesapla/page.tsx`
- Create: `app/hesapla/page.test.tsx`

**Interfaces:**
- Consumes: `VehicleSelect`/`VehicleSelection`, `TramerRows`, `ResultCard`, `calculate`/`Tramer`/`CalcResult`, shadcn `Button`/`Alert`.
- Produces: the calculator at route `/hesapla` with new headings/section copy. (Logic identical to the existing `app/page.tsx`.)

- [ ] **Step 1: Write the failing test**

Create `app/hesapla/page.test.tsx`:
```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Page from "@/app/hesapla/page";

vi.mock("@/lib/api", () => ({
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
  getYears: vi.fn(async () => [2012]),
  calculate: vi.fn(async () => ({
    current_price: 513536,
    total_ratio: 0.2562,
    current_tramer: 131598,
    tramerli_value: 381938,
    warnings: null,
  })),
}));

describe("Hesapla page", () => {
  beforeEach(() => vi.clearAllMocks());

  it("selects a vehicle, calculates, and shows the result", async () => {
    render(<Page />);
    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));
    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "3" } });
    await waitFor(() => screen.getByRole("option", { name: "147" }));
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "210" } });
    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    fireEvent.click(screen.getByRole("button", { name: /hesapla/i }));
    await waitFor(() => screen.getByText(/381\.938/));
    expect(screen.getByText("Aracınızın tramerli değeri")).toBeInTheDocument();
  });

  it("keeps Hesapla disabled until a full vehicle is selected", async () => {
    render(<Page />);
    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));
    expect(screen.getByRole("button", { name: /hesapla/i })).toBeDisabled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- app/hesapla/page.test.tsx`
Expected: FAIL — cannot resolve `@/app/hesapla/page`.

- [ ] **Step 3: Create `app/hesapla/page.tsx`**

```tsx
"use client";

import { useState } from "react";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";
import { TramerRows } from "@/components/TramerRows";
import { ResultCard } from "@/components/ResultCard";
import { calculate, type Tramer, type CalcResult } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function Page() {
  const [vehicle, setVehicle] = useState<VehicleSelection>({
    brandCode: null,
    modelCode: null,
    year: null,
  });
  const [tramers, setTramers] = useState<Tramer[]>([]);
  const [result, setResult] = useState<CalcResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready =
    vehicle.brandCode !== null &&
    vehicle.modelCode !== null &&
    vehicle.year !== null;

  async function onCalculate() {
    if (!ready) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await calculate({
        brand_code: vehicle.brandCode!,
        model_code: vehicle.modelCode!,
        year: vehicle.year!,
        tramers,
      });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bir hata oluştu");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl space-y-8 p-4 sm:p-6">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl font-bold tracking-tight text-[#152b46]">
          Aracınız ne eder?
        </h1>
        <p className="text-sm text-muted-foreground">
          Aracınızı seçin, varsa tramer kayıtlarınızı ekleyin.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          1 · Aracınız
        </h2>
        <VehicleSelect
          onChange={(v) => {
            setVehicle(v);
            setResult(null);
            setError(null);
          }}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          2 · Tramer kayıtları{" "}
          <span className="normal-case tracking-normal text-muted-foreground/70">
            · opsiyonel
          </span>
        </h2>
        <TramerRows
          onChange={(t) => {
            setTramers(t);
            setResult(null);
          }}
        />
      </section>

      <div>
        <Button onClick={onCalculate} disabled={!ready || loading} className="w-full">
          {loading ? "Hesaplanıyor…" : "Hesapla"}
        </Button>
        {!ready && (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Önce aracınızı seçin
          </p>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {result && <ResultCard result={result} />}
    </main>
  );
}
```

- [ ] **Step 4: Run test + build**

Run:
```bash
npm test -- app/hesapla/page.test.tsx
npm run build
```
Expected: the two hesapla tests pass; build succeeds (both `/` (old) and `/hesapla` exist for now).

- [ ] **Step 5: Commit**

```bash
git add app/hesapla/page.tsx app/hesapla/page.test.tsx
git commit -m "feat: calculator at /hesapla with sectioned copy"
```

---

### Task 5: Landing section components

**Files:**
- Create: `components/landing/Hero.tsx`
- Create: `components/landing/HowItWorks.tsx`
- Create: `components/landing/WhyTramerli.tsx`
- Create: `components/landing/ClosingCTA.tsx`
- Test: `components/landing/Landing.test.tsx`

**Interfaces:**
- Consumes: `next/link`.
- Produces: `Hero`, `HowItWorks`, `WhyTramerli`, `ClosingCTA` (all `(): JSX.Element`). Hero and ClosingCTA contain a link to `/hesapla`.

- [ ] **Step 1: Write the failing test**

Create `components/landing/Landing.test.tsx`:
```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { WhyTramerli } from "@/components/landing/WhyTramerli";
import { ClosingCTA } from "@/components/landing/ClosingCTA";

describe("Landing sections", () => {
  it("Hero shows the headline and a CTA to /hesapla", () => {
    render(<Hero />);
    expect(screen.getByRole("heading", { name: /ne eder/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ücretsiz hesapla/i })).toHaveAttribute("href", "/hesapla");
  });
  it("HowItWorks lists the three steps", () => {
    render(<HowItWorks />);
    expect(screen.getByText(/Aracınızı seçin/i)).toBeInTheDocument();
    expect(screen.getByText(/Tramerinizi girin/i)).toBeInTheDocument();
    expect(screen.getByText(/Değerini görün/i)).toBeInTheDocument();
  });
  it("WhyTramerli explains the source and the reference disclaimer", () => {
    render(<WhyTramerli />);
    expect(screen.getByText(/TSB/)).toBeInTheDocument();
    expect(screen.getByText(/referans değerdir/i)).toBeInTheDocument();
  });
  it("ClosingCTA links to /hesapla", () => {
    render(<ClosingCTA />);
    expect(screen.getByRole("link", { name: /aracımı hesapla/i })).toHaveAttribute("href", "/hesapla");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- components/landing/Landing.test.tsx`
Expected: FAIL — cannot resolve the landing modules.

- [ ] **Step 3: Implement `components/landing/Hero.tsx`**

```tsx
import Link from "next/link";

export function Hero() {
  return (
    <section className="mx-auto max-w-2xl px-4 py-14 text-center sm:px-6 sm:py-20">
      <span className="mb-5 inline-block rounded-full border border-[#f0e2c9] bg-accent px-3 py-1.5 text-xs uppercase tracking-wide text-accent-foreground">
        Resmî TSB kasko değerleriyle
      </span>
      <h1 className="font-serif text-5xl font-semibold leading-tight tracking-tight text-[#152b46]">
        Aracınız bugün
        <br />
        ne eder?
      </h1>
      <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-muted-foreground">
        Tramer kaydı değerini düşürdü mü, ne kadar? Aracınızı seçin, hasar
        geçmişinizi girin; güncel değerini saniyeler içinde gösterelim.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/hesapla"
          className="rounded-xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground"
        >
          Ücretsiz Hesapla →
        </Link>
        <span className="text-sm text-muted-foreground">30 saniyede · kayıt yok</span>
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Implement `components/landing/HowItWorks.tsx`**

```tsx
const STEPS = [
  { n: 1, t: "Aracınızı seçin", d: "Marka, model ve yıl" },
  { n: 2, t: "Tramerinizi girin", d: "Hasar tarihi ve tutarı (yoksa boş bırakın)" },
  { n: 3, t: "Değerini görün", d: "Tramer etkisi düşülmüş güncel değer" },
];

export function HowItWorks() {
  return (
    <section className="border-y border-border bg-card px-4 py-10 sm:px-6">
      <p className="mb-7 text-center text-xs uppercase tracking-wide text-muted-foreground">
        3 adımda sonuç
      </p>
      <div className="mx-auto flex max-w-3xl flex-col gap-7 sm:flex-row sm:gap-5">
        {STEPS.map((s) => (
          <div key={s.n} className="flex-1 text-center">
            <div
              className={`mx-auto mb-3 flex h-9 w-9 items-center justify-center rounded-full font-bold ${
                s.n === 3
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-primary"
              }`}
            >
              {s.n}
            </div>
            <div className="text-sm font-semibold">{s.t}</div>
            <div className="mt-1 text-sm text-muted-foreground">{s.d}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 5: Implement `components/landing/WhyTramerli.tsx`**

```tsx
export function WhyTramerli() {
  return (
    <section className="mx-auto max-w-xl px-4 py-12 text-center sm:px-6">
      <h2 className="font-serif text-2xl font-semibold tracking-tight text-[#152b46]">
        Rakam nereden geliyor?
      </h2>
      <p className="mt-3.5 text-[15px] leading-relaxed text-muted-foreground">
        Aracınızın kasko değeri, Türkiye Sigorta Birliği&apos;nin (TSB) her ay
        yayımladığı resmî listeden gelir. Girdiğiniz tramer, oluştuğu tarihteki
        kasko değerine oranlanır; aynı oran bugünkü değere uygulanıp düşülür.
        Böylece alış-satış pazarlığında elinizde somut bir rakam olur.
      </p>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Sonuç bir referans değerdir; aracın durumu, kilometresi ve pazarlığa göre
        piyasa fiyatı değişebilir.
      </p>
    </section>
  );
}
```

- [ ] **Step 6: Implement `components/landing/ClosingCTA.tsx`**

```tsx
import Link from "next/link";

export function ClosingCTA() {
  return (
    <section className="bg-[#152b46] px-4 py-11 text-center text-white sm:px-6">
      <p className="font-serif text-2xl font-semibold tracking-tight">
        Merak etmeyin, ücretsiz.
      </p>
      <p className="mt-2 text-sm text-[#aab6c6]">Kayıt yok, 30 saniyede sonuç.</p>
      <Link
        href="/hesapla"
        className="mt-5 inline-block rounded-xl bg-[#d8a24a] px-7 py-3 text-base font-bold text-[#23170a]"
      >
        Aracımı Hesapla →
      </Link>
    </section>
  );
}
```

- [ ] **Step 7: Run tests + build**

Run:
```bash
npm test -- components/landing/Landing.test.tsx
npm run build
```
Expected: 4 landing tests pass; build succeeds.

- [ ] **Step 8: Commit**

```bash
git add components/landing/
git commit -m "feat: landing section components"
```

---

### Task 6: Landing page at `/` + final build/e2e

**Files:**
- Replace: `app/page.tsx` (calculator → landing)
- Delete: `app/page.test.tsx` (old calculator test; replaced by `app/hesapla/page.test.tsx`)
- Create: `app/page.test.tsx` (landing test)
- Modify: `README.md` (routes note)

**Interfaces:**
- Consumes: `Hero`, `HowItWorks`, `WhyTramerli`, `ClosingCTA`.
- Produces: the landing page at `/`.

- [ ] **Step 1: Replace the old calculator page test with a landing test**

Overwrite `app/page.test.tsx`:
```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import Page from "@/app/page";

describe("Landing page", () => {
  it("renders the hero and a CTA to /hesapla", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { name: /ne eder/i })).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /hesapla/i }).some((a) => a.getAttribute("href") === "/hesapla")
    ).toBe(true);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- app/page.test.tsx`
Expected: FAIL — current `app/page.tsx` is the calculator (no hero heading), and it is a client component importing `@/lib/api` (the old test mocked it; the new test does not).

- [ ] **Step 3: Replace `app/page.tsx` with the landing**

Overwrite `app/page.tsx`:
```tsx
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { WhyTramerli } from "@/components/landing/WhyTramerli";
import { ClosingCTA } from "@/components/landing/ClosingCTA";

export default function Page() {
  return (
    <main className="w-full">
      <Hero />
      <HowItWorks />
      <WhyTramerli />
      <ClosingCTA />
    </main>
  );
}
```

- [ ] **Step 4: Run full suite + build**

Run:
```bash
npm test
npm run build
```
Expected: all tests pass (landing test green, hesapla flow green, component tests green); build shows routes `/` and `/hesapla`.

- [ ] **Step 5: Update README routes note**

In `README.md`, under the Structure section, add these two lines:
```markdown
- `app/page.tsx` — landing page (`/`)
- `app/hesapla/page.tsx` — calculator (`/hesapla`)
```
(Adjust/replace the existing `app/page.tsx — calculator page` line accordingly.)

- [ ] **Step 6: Live e2e — rebuild the frontend image and verify both routes**

Run (from the `kaskom/` container root, backend already running):
```bash
cd /Users/suphero/Projects/suphero/kaskom
docker compose up -d --build frontend
curl -s localhost:3000 | grep -o "ne eder"          # landing hero present
curl -s localhost:3000/hesapla | grep -o "Aracınız ne eder"   # calculator present
```
Expected: `/` returns the landing hero text; `/hesapla` returns the calculator heading. Then open `http://localhost:3000` and confirm the warm theme, click "Ücretsiz Hesapla", calculate a real vehicle, and see the styled result card.

- [ ] **Step 7: Commit**

```bash
cd /Users/suphero/Projects/suphero/kaskom/kaskom-frontend
git add app/page.tsx app/page.test.tsx README.md
git commit -m "feat: landing page at / and calculator at /hesapla"
```

---

## Self-Review

**Spec coverage:**
- Visual identity (paper/navy/copper tokens) → Task 1. ✓
- Serif display font → Task 1. ✓
- Routing `/` landing + `/hesapla` calculator → Tasks 4, 6. ✓
- Shared header/footer → Task 2. ✓
- Landing sections + approved copy (Hero, 3 steps, Why, Closing) → Task 5; assembled in Task 6. ✓
- /hesapla copy (title, 1·/2· sections, opsiyonel, "Önce aracınızı seçin") → Task 4. ✓
- Calculator component copy (placeholders, empty-state, ResultCard labels + serif amount + reference note) → Task 3. ✓
- Metadata / tramerli.com → Task 1. ✓
- Logic unchanged → Tasks reuse the existing calculate flow verbatim; only copy/markup/theme change. ✓
- Test impact (move page test to /hesapla, update ResultCard test, landing tests) → Tasks 3, 4, 6. ✓

**Placeholder scan:** No TBD/TODO; every code step contains complete code.

**Type consistency:** Component prop signatures (`VehicleSelect onChange`, `TramerRows onChange`, `ResultCard result`) are unchanged from the existing implementation. `Hero/HowItWorks/WhyTramerli/ClosingCTA` are no-arg components used consistently in Task 5 (tests) and Task 6 (page). `SiteHeader`/`SiteFooter` no-arg, defined Task 2 and used in layout.

**Note (theme over hardcoded hex):** A few brand-specific shades (`#152b46` dark navy headings, `#d8a24a` copper-on-dark, `#aab6c6`) are used as arbitrary Tailwind values where no semantic token fits; the rest use theme tokens so the reskin stays centralized.
