# Kaskom Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the mobile-first Next.js UI where a user selects vehicle brand/model/year, enters tramer records (month+year + amount), and sees the current tramer-adjusted insurance value from the backend API.

**Architecture:** Client-side Next.js (App Router) + TypeScript. A single page holds state with `useState`; a typed `lib/api.ts` calls the Go backend directly via `fetch` (NEXT_PUBLIC_API_URL). Vehicle pickers use native `<select>` (mobile-friendly, long lists); buttons/inputs/card/alert use shadcn/ui. Pure helpers (`lib/format.ts`) and the API client are unit-tested; components and the page flow are tested with React Testing Library against a mocked `lib/api`.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, shadcn/ui, Vitest + React Testing Library (jsdom).

## Global Constraints

- Project at repo root `kaskom-frontend/` (no `src/` dir); import alias `@/*` → repo root.
- Turkish UI copy. Currency formatting `tr-TR` / TRY, 0 fraction digits; percent `tr-TR`, 1 fraction digit.
- Backend base URL from `process.env.NEXT_PUBLIC_API_URL`.
- API contract (do not change):
  - `GET /brands` → `[{code:number, name:string}]`
  - `GET /brands/{brand}/models` → `[{code:number, name:string}]`
  - `GET /brands/{brand}/models/{model}/years` → `[number]`
  - `POST /calculate` body `{brand_code, model_code, year, tramers:[{date:"YYYY-MM-DD", amount}]}` → `{current_price, total_ratio, current_tramer, tramerli_value, warnings:string[]|null}`
- Tramer row date sent as `YYYY-MM-01` from selected month+year. Tramers optional; rows missing month/year/amount or amount ≤ 0 are filtered out before sending.
- Vehicle brand/model/year use native `<select>`; shadcn/ui for button, input, card, alert, label.
- Day 1: no auth, no saving. YAGNI.

---

### Task 1: Scaffold project + Tailwind + shadcn + Vitest

**Files:**
- Create: whole `kaskom-frontend/` Next.js app (via CLI)
- Create: `vitest.config.ts`, `vitest.setup.ts`
- Create: `lib/smoke.test.ts` (throwaway to prove the test runner works)
- Modify: `package.json` (test script)

**Interfaces:**
- Consumes: nothing.
- Produces: a runnable Next.js app with a green `npm test` and a working `@/*` alias.

- [ ] **Step 1: Scaffold Next.js into the existing repo dir**

The repo `kaskom-frontend/` already exists (git initialized, has `.gitignore` and `docs/`). Scaffold in place:
```bash
cd kaskom-frontend
npx create-next-app@latest . --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm --yes
```
Expected: Next.js app files created at repo root (`app/`, `package.json`, `tsconfig.json`, `next.config.*`, `app/globals.css` with Tailwind). If prompted to overwrite, keep existing `docs/` and `.gitignore`.

- [ ] **Step 2: Verify the dev build compiles**

Run:
```bash
npm run build
```
Expected: build succeeds (Next.js compiles the default page).

- [ ] **Step 3: Init shadcn/ui and add components**

Run:
```bash
npx shadcn@latest init --yes -b neutral
npx shadcn@latest add button input card alert label --yes
```
Expected: creates `components.json`, `components/ui/button.tsx`, `input.tsx`, `card.tsx`, `alert.tsx`, `label.tsx`, and a `lib/utils.ts` with `cn()`. (If the CLI flags differ, run `npx shadcn@latest init` and `add` interactively accepting defaults; the deliverable is those component files existing.)

- [ ] **Step 4: Add Vitest + RTL dev deps**

Run:
```bash
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

- [ ] **Step 5: Add Vitest config and setup**

Create `vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
});
```

Create `vitest.setup.ts`:
```ts
import "@testing-library/jest-dom";
```

Add to `package.json` scripts (keep existing ones):
```json
"test": "vitest run"
```

- [ ] **Step 6: Add a smoke test and run it**

Create `lib/smoke.test.ts`:
```ts
import { describe, it, expect } from "vitest";

describe("smoke", () => {
  it("runs the test runner", () => {
    expect(1 + 1).toBe(2);
  });
});
```

Run: `npm test`
Expected: 1 passing test.

- [ ] **Step 7: Remove the smoke test and commit**

```bash
rm lib/smoke.test.ts
git add -A
git commit -m "chore: scaffold Next.js + Tailwind + shadcn + Vitest"
```

---

### Task 2: Formatting helpers (`lib/format.ts`)

**Files:**
- Create: `lib/format.ts`
- Test: `lib/format.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `function formatCurrency(value: number): string` — `tr-TR` TRY, no fraction digits (e.g. `381938` → `"₺381.938"`).
  - `function formatPercent(ratio: number): string` — input is a 0..1 ratio; `tr-TR` percent, 1 fraction digit (e.g. `0.2562` → `"%25,6"`).

- [ ] **Step 1: Write the failing test**

Create `lib/format.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { formatCurrency, formatPercent } from "@/lib/format";

describe("formatCurrency", () => {
  it("formats whole TRY with no decimals", () => {
    // Non-breaking spaces are used by Intl; normalize before asserting.
    expect(formatCurrency(381938).replace(/ /g, " ")).toBe("₺381.938");
  });
  it("formats zero", () => {
    expect(formatCurrency(0).replace(/ /g, " ")).toBe("₺0");
  });
});

describe("formatPercent", () => {
  it("formats a ratio as tr-TR percent with one decimal", () => {
    expect(formatPercent(0.2562).replace(/ /g, " ")).toBe("%25,6");
  });
  it("formats zero", () => {
    expect(formatPercent(0).replace(/ /g, " ")).toBe("%0");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- lib/format.test.ts`
Expected: FAIL — cannot resolve `@/lib/format`.

- [ ] **Step 3: Write minimal implementation**

Create `lib/format.ts`:
```ts
const currency = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  maximumFractionDigits: 0,
});

const percent = new Intl.NumberFormat("tr-TR", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** Formats a whole-TRY amount, e.g. 381938 -> "₺381.938". */
export function formatCurrency(value: number): string {
  return currency.format(value);
}

/** Formats a 0..1 ratio as a percent, e.g. 0.2562 -> "%25,6". */
export function formatPercent(ratio: number): string {
  return percent.format(ratio);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- lib/format.test.ts`
Expected: PASS (4 assertions).

- [ ] **Step 5: Commit**

```bash
git add lib/format.ts lib/format.test.ts
git commit -m "feat: tr-TR currency and percent formatting"
```

---

### Task 3: API client (`lib/api.ts`)

**Files:**
- Create: `lib/api.ts`
- Test: `lib/api.test.ts`

**Interfaces:**
- Consumes: `process.env.NEXT_PUBLIC_API_URL`.
- Produces:
  - `type Brand = { code: number; name: string }`
  - `type Model = { code: number; name: string }`
  - `type Tramer = { date: string; amount: number }`
  - `type CalcRequest = { brand_code: number; model_code: number; year: number; tramers: Tramer[] }`
  - `type CalcResult = { current_price: number; total_ratio: number; current_tramer: number; tramerli_value: number; warnings: string[] | null }`
  - `function getBrands(): Promise<Brand[]>`
  - `function getModels(brandCode: number): Promise<Model[]>`
  - `function getYears(brandCode: number, modelCode: number): Promise<number[]>`
  - `function calculate(req: CalcRequest): Promise<CalcResult>`

- [ ] **Step 1: Write the failing test**

Create `lib/api.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getModels, calculate } from "@/lib/api";

describe("api client", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("getModels calls the right URL and returns json", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ code: 1, name: "X" }],
    });
    vi.stubGlobal("fetch", fetchMock);

    const models = await getModels(3);

    expect(fetchMock).toHaveBeenCalledWith("http://api.test/brands/3/models");
    expect(models).toEqual([{ code: 1, name: "X" }]);
  });

  it("calculate POSTs the payload and returns the result", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        current_price: 2000000,
        total_ratio: 0.1,
        current_tramer: 200000,
        tramerli_value: 1800000,
        warnings: null,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await calculate({
      brand_code: 3,
      model_code: 1,
      year: 2020,
      tramers: [{ date: "2023-06-01", amount: 100000 }],
    });

    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api.test/calculate");
    expect(opts.method).toBe("POST");
    expect(JSON.parse(opts.body).tramers[0].date).toBe("2023-06-01");
    expect(res.tramerli_value).toBe(1800000);
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    );
    await expect(getModels(3)).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- lib/api.test.ts`
Expected: FAIL — cannot resolve `@/lib/api`.

- [ ] **Step 3: Write minimal implementation**

Create `lib/api.ts`:
```ts
export type Brand = { code: number; name: string };
export type Model = { code: number; name: string };
export type Tramer = { date: string; amount: number };
export type CalcRequest = {
  brand_code: number;
  model_code: number;
  year: number;
  tramers: Tramer[];
};
export type CalcResult = {
  current_price: number;
  total_ratio: number;
  current_tramer: number;
  tramerli_value: number;
  warnings: string[] | null;
};

function baseUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL;
  if (!url) throw new Error("NEXT_PUBLIC_API_URL is not set");
  return url.replace(/\/$/, "");
}

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(baseUrl() + path);
  if (!res.ok) throw new Error(`İstek başarısız (${res.status})`);
  return (await res.json()) as T;
}

export function getBrands(): Promise<Brand[]> {
  return getJSON<Brand[]>("/brands");
}

export function getModels(brandCode: number): Promise<Model[]> {
  return getJSON<Model[]>(`/brands/${brandCode}/models`);
}

export function getYears(brandCode: number, modelCode: number): Promise<number[]> {
  return getJSON<number[]>(`/brands/${brandCode}/models/${modelCode}/years`);
}

export async function calculate(req: CalcRequest): Promise<CalcResult> {
  const res = await fetch(baseUrl() + "/calculate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(`Hesaplama başarısız (${res.status})`);
  return (await res.json()) as CalcResult;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- lib/api.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/api.ts lib/api.test.ts
git commit -m "feat: typed backend API client"
```

---

### Task 4: VehicleSelect component

**Files:**
- Create: `components/VehicleSelect.tsx`
- Test: `components/VehicleSelect.test.tsx`

**Interfaces:**
- Consumes: `getBrands`, `getModels`, `getYears`, `Brand`, `Model` from `@/lib/api`.
- Produces:
  - `type VehicleSelection = { brandCode: number | null; modelCode: number | null; year: number | null }`
  - `function VehicleSelect(props: { onChange: (sel: VehicleSelection) => void }): JSX.Element`
  - Behavior: loads brands on mount (native `<select>`); when a brand is chosen, loads its models and resets model+year; when a model is chosen, loads its years and resets year. Calls `onChange` with the current selection after every change.

- [ ] **Step 1: Write the failing test**

Create `components/VehicleSelect.test.tsx`:
```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { VehicleSelect } from "@/components/VehicleSelect";

vi.mock("@/lib/api", () => ({
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
  getYears: vi.fn(async () => [2012, 2011]),
}));

describe("VehicleSelect", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cascades brand -> model -> year and reports the selection", async () => {
    const onChange = vi.fn();
    render(<VehicleSelect onChange={onChange} />);

    // brands load
    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));

    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "3" } });
    await waitFor(() => screen.getByRole("option", { name: "147" }));

    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "210" } });
    await waitFor(() => screen.getByRole("option", { name: "2012" }));

    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    expect(onChange).toHaveBeenLastCalledWith({
      brandCode: 3,
      modelCode: 210,
      year: 2012,
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- components/VehicleSelect.test.tsx`
Expected: FAIL — cannot resolve `@/components/VehicleSelect`.

- [ ] **Step 3: Write minimal implementation**

Create `components/VehicleSelect.tsx`:
```tsx
"use client";

import { useEffect, useState } from "react";
import { getBrands, getModels, getYears, type Brand, type Model } from "@/lib/api";
import { Label } from "@/components/ui/label";

export type VehicleSelection = {
  brandCode: number | null;
  modelCode: number | null;
  year: number | null;
};

const selectClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base disabled:opacity-50";

export function VehicleSelect({
  onChange,
}: {
  onChange: (sel: VehicleSelection) => void;
}) {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [brandCode, setBrandCode] = useState<number | null>(null);
  const [modelCode, setModelCode] = useState<number | null>(null);
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    getBrands().then(setBrands).catch(() => setBrands([]));
  }, []);

  function report(next: VehicleSelection) {
    onChange(next);
  }

  async function onBrand(value: string) {
    const code = value ? Number(value) : null;
    setBrandCode(code);
    setModelCode(null);
    setYear(null);
    setModels([]);
    setYears([]);
    report({ brandCode: code, modelCode: null, year: null });
    if (code !== null) setModels(await getModels(code));
  }

  async function onModel(value: string) {
    const code = value ? Number(value) : null;
    setModelCode(code);
    setYear(null);
    setYears([]);
    report({ brandCode, modelCode: code, year: null });
    if (code !== null && brandCode !== null) setYears(await getYears(brandCode, code));
  }

  function onYear(value: string) {
    const y = value ? Number(value) : null;
    setYear(y);
    report({ brandCode, modelCode, year: y });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="brand">Marka</Label>
        <select
          id="brand"
          className={selectClass}
          value={brandCode ?? ""}
          onChange={(e) => onBrand(e.target.value)}
        >
          <option value="">Marka seçin</option>
          {brands.map((b) => (
            <option key={b.code} value={b.code}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="model">Model</Label>
        <select
          id="model"
          className={selectClass}
          value={modelCode ?? ""}
          disabled={brandCode === null}
          onChange={(e) => onModel(e.target.value)}
        >
          <option value="">Model seçin</option>
          {models.map((m) => (
            <option key={m.code} value={m.code}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="year">Yıl</Label>
        <select
          id="year"
          className={selectClass}
          value={year ?? ""}
          disabled={modelCode === null}
          onChange={(e) => onYear(e.target.value)}
        >
          <option value="">Yıl seçin</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- components/VehicleSelect.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/VehicleSelect.tsx components/VehicleSelect.test.tsx
git commit -m "feat: cascading vehicle brand/model/year select"
```

---

### Task 5: TramerRows component

**Files:**
- Create: `components/TramerRows.tsx`
- Test: `components/TramerRows.test.tsx`

**Interfaces:**
- Consumes: `Tramer` from `@/lib/api`; shadcn `Button`, `Input`.
- Produces:
  - `function TramerRows(props: { onChange: (tramers: Tramer[]) => void }): JSX.Element`
  - Behavior: renders zero or more rows of (Ay select 1–12, Yıl select, Tutar input). "+ Tramer ekle" adds a row; each row has a remove control. After any edit it calls `onChange` with the API-ready list: only rows with month, year, and amount > 0, each as `{ date: "YYYY-MM-01", amount }`.

- [ ] **Step 1: Write the failing test**

Create `components/TramerRows.test.tsx`:
```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TramerRows } from "@/components/TramerRows";

describe("TramerRows", () => {
  it("adds a row and reports a valid tramer with YYYY-MM-01 date", () => {
    const onChange = vi.fn();
    render(<TramerRows onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));

    fireEvent.change(screen.getByLabelText("Ay"), { target: { value: "6" } });
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2023" } });
    fireEvent.change(screen.getByLabelText("Tutar"), { target: { value: "100000" } });

    expect(onChange).toHaveBeenLastCalledWith([
      { date: "2023-06-01", amount: 100000 },
    ]);
  });

  it("omits incomplete rows", () => {
    const onChange = vi.fn();
    render(<TramerRows onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));
    fireEvent.change(screen.getByLabelText("Ay"), { target: { value: "6" } });
    // no year, no amount
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- components/TramerRows.test.tsx`
Expected: FAIL — cannot resolve `@/components/TramerRows`.

- [ ] **Step 3: Write minimal implementation**

Create `components/TramerRows.tsx`:
```tsx
"use client";

import { useState } from "react";
import type { Tramer } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Row = { month: string; year: string; amount: string };

const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

const NOW_YEAR = 2026;
const YEARS = Array.from({ length: NOW_YEAR - 2005 + 1 }, (_, i) => NOW_YEAR - i);

const selectClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base";

function toTramers(rows: Row[]): Tramer[] {
  const out: Tramer[] = [];
  for (const r of rows) {
    const month = Number(r.month);
    const year = Number(r.year);
    const amount = Number(r.amount);
    if (!month || !year || !amount || amount <= 0) continue;
    out.push({
      date: `${year}-${String(month).padStart(2, "0")}-01`,
      amount,
    });
  }
  return out;
}

export function TramerRows({ onChange }: { onChange: (tramers: Tramer[]) => void }) {
  const [rows, setRows] = useState<Row[]>([]);

  function update(next: Row[]) {
    setRows(next);
    onChange(toTramers(next));
  }

  function addRow() {
    update([...rows, { month: "", year: "", amount: "" }]);
  }

  function removeRow(i: number) {
    update(rows.filter((_, idx) => idx !== i));
  }

  function setField(i: number, key: keyof Row, value: string) {
    update(rows.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));
  }

  return (
    <div className="space-y-4">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor={`ay-${i}`}>Ay</Label>
            <select
              id={`ay-${i}`}
              aria-label="Ay"
              className={selectClass}
              value={r.month}
              onChange={(e) => setField(i, "month", e.target.value)}
            >
              <option value="">Ay</option>
              {MONTHS.map((name, idx) => (
                <option key={idx} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`yil-${i}`}>Yıl</Label>
            <select
              id={`yil-${i}`}
              aria-label="Yıl"
              className={selectClass}
              value={r.year}
              onChange={(e) => setField(i, "year", e.target.value)}
            >
              <option value="">Yıl</option>
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`tutar-${i}`}>Tutar (₺)</Label>
            <Input
              id={`tutar-${i}`}
              aria-label="Tutar"
              type="number"
              inputMode="numeric"
              min={0}
              value={r.amount}
              onChange={(e) => setField(i, "amount", e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            aria-label="Tramer satırını sil"
            onClick={() => removeRow(i)}
          >
            Sil
          </Button>
        </div>
      ))}
      <Button type="button" variant="secondary" onClick={addRow}>
        + Tramer ekle
      </Button>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- components/TramerRows.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add components/TramerRows.tsx components/TramerRows.test.tsx
git commit -m "feat: dynamic tramer rows (month/year/amount)"
```

---

### Task 6: ResultCard component

**Files:**
- Create: `components/ResultCard.tsx`
- Test: `components/ResultCard.test.tsx`

**Interfaces:**
- Consumes: `CalcResult` from `@/lib/api`; `formatCurrency`, `formatPercent` from `@/lib/format`; shadcn `Card`, `Alert`.
- Produces:
  - `function ResultCard(props: { result: CalcResult }): JSX.Element` — shows tramerli value (headline), current price, total ratio (percent), current tramer, and any warnings.

- [ ] **Step 1: Write the failing test**

Create `components/ResultCard.test.tsx`:
```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultCard } from "@/components/ResultCard";

describe("ResultCard", () => {
  it("shows the tramerli value and warnings", () => {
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
    // Headline tramerli value (non-breaking spaces normalized via textContent match)
    expect(screen.getByText(/381\.938/)).toBeInTheDocument();
    expect(screen.getByText(/25,6/)).toBeInTheDocument();
    expect(screen.getByText(/mevcut veriden eski/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- components/ResultCard.test.tsx`
Expected: FAIL — cannot resolve `@/components/ResultCard`.

- [ ] **Step 3: Write minimal implementation**

Create `components/ResultCard.tsx`:
```tsx
import type { CalcResult } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ResultCard({ result }: { result: CalcResult }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tramerli değer</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-3xl font-bold">{formatCurrency(result.tramerli_value)}</p>

        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Güncel kasko değeri</dt>
            <dd>{formatCurrency(result.current_price)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Toplam tramer oranı</dt>
            <dd>{formatPercent(result.total_ratio)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Güncel tramer tutarı</dt>
            <dd>{formatCurrency(result.current_tramer)}</dd>
          </div>
        </dl>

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

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- components/ResultCard.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/ResultCard.tsx components/ResultCard.test.tsx
git commit -m "feat: result card"
```

---

### Task 7: Main page wiring (`app/page.tsx`)

**Files:**
- Modify/replace: `app/page.tsx`
- Modify: `app/layout.tsx` (set `lang="tr"`, page title)
- Test: `app/page.test.tsx`

**Interfaces:**
- Consumes: `VehicleSelect`+`VehicleSelection`, `TramerRows`, `ResultCard`, `calculate`+`Tramer`+`CalcResult` from their modules; shadcn `Button`, `Alert`.
- Produces: the assembled single-page calculator.

- [ ] **Step 1: Write the failing test**

Create `app/page.test.tsx`:
```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Page from "@/app/page";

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

describe("Calculator page", () => {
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
    expect(screen.getByText(/381\.938/)).toBeInTheDocument();
  });

  it("keeps Hesapla disabled until a full vehicle is selected", async () => {
    render(<Page />);
    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));
    expect(screen.getByRole("button", { name: /hesapla/i })).toBeDisabled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- app/page.test.tsx`
Expected: FAIL — current default `app/page.tsx` has none of this.

- [ ] **Step 3: Replace `app/page.tsx`**

Replace the entire contents of `app/page.tsx`:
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
    <main className="mx-auto max-w-xl space-y-8 p-4 sm:p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">Tramerli Kasko Değeri</h1>
        <p className="text-sm text-muted-foreground">
          Aracınızı seçin, tramer kayıtlarınızı girin, güncel değeri görün.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Araç</h2>
        <VehicleSelect onChange={setVehicle} />
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Tramer kayıtları</h2>
        <TramerRows onChange={setTramers} />
      </section>

      <Button onClick={onCalculate} disabled={!ready || loading} className="w-full">
        {loading ? "Hesaplanıyor…" : "Hesapla"}
      </Button>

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

- [ ] **Step 4: Set document language and title in `app/layout.tsx`**

In `app/layout.tsx`, ensure the `<html>` tag uses `lang="tr"` and set the metadata title. Change the `lang` attribute (default is `"en"`) to `"tr"`, and set:
```tsx
export const metadata = {
  title: "Tramerli Kasko Değeri",
  description: "Aracınızın güncel tramerli kasko değerini hesaplayın.",
};
```
(Keep the rest of the generated layout — fonts, body, `{children}` — intact.)

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- app/page.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 6: Run the full suite + build**

Run:
```bash
npm test
npm run build
```
Expected: all tests pass; production build succeeds.

- [ ] **Step 7: Commit**

```bash
git add app/page.tsx app/page.test.tsx app/layout.tsx
git commit -m "feat: assemble calculator page"
```

---

### Task 8: Dockerfile + compose service + README + manual e2e

**Files:**
- Create: `Dockerfile`
- Modify: `next.config.*` (enable `output: "standalone"`)
- Create: `README.md`
- Modify (untracked, at `kaskom/` root): `docker-compose.yml`

**Interfaces:**
- Consumes: the built app.
- Produces: a containerized frontend and one-command local run alongside the backend.

- [ ] **Step 1: Enable standalone output**

In `next.config.ts` (or `.mjs`), add `output: "standalone"` to the config object. Example final file:
```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
};

export default nextConfig;
```

- [ ] **Step 2: Write the Dockerfile**

Create `Dockerfile`:
```dockerfile
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
```
Note: `NEXT_PUBLIC_API_URL` is inlined at build time, so it is passed as a build ARG.

- [ ] **Step 3: Add the frontend service to the root compose**

In `/Users/suphero/Projects/suphero/kaskom/docker-compose.yml`, add under `services:`:
```yaml
  frontend:
    build:
      context: ./kaskom-frontend
      dockerfile: Dockerfile
      args:
        NEXT_PUBLIC_API_URL: http://localhost:8080
    image: kaskom-frontend:latest
    ports:
      - "3000:3000"
    depends_on:
      - backend
```
Note: the browser (not the container) calls the backend, so `NEXT_PUBLIC_API_URL` is the host-reachable `http://localhost:8080`.

- [ ] **Step 4: Write the README**

Create `README.md`:
```markdown
# kaskom-frontend

Mobile-first Next.js UI for the Kaskom tramer valuation app. Calls the
`kaskom-backend` HTTP API directly from the browser.

## Develop
```bash
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8080" > .env.local
npm run dev      # http://localhost:3000 (backend must be running)
```

## Test
```bash
npm test         # Vitest + React Testing Library
```

## Build / Docker
Built and run with the backend from the `kaskom/` container root:
```bash
docker compose up -d --build frontend
```
`NEXT_PUBLIC_API_URL` is inlined at build time (browser-side calls), defaulting to
`http://localhost:8080`.
```

- [ ] **Step 5: Manual end-to-end check**

Run (from `kaskom/` root, backend already built per its README):
```bash
docker compose up -d --build frontend
```
Then open `http://localhost:3000`, select a brand/model/year, add a tramer row (e.g. Haziran 2023, 100000), and click Hesapla. Confirm a result card with a tramerli value appears.
Expected: the flow works against the live backend.

- [ ] **Step 6: Commit**

```bash
git add Dockerfile next.config.* README.md
git commit -m "feat: dockerize frontend and document setup"
```
(The root `docker-compose.yml` is outside the repo and is not committed here.)

---

## Self-Review

**Spec coverage:**
- Next.js App Router + TS + Tailwind + shadcn → Task 1. ✓
- Direct browser fetch via NEXT_PUBLIC_API_URL → Task 3 (`lib/api.ts`). ✓
- Cascading brand→model→year → Task 4. ✓
- Tramer rows month+year+amount, optional, filtered, `YYYY-MM-01` → Task 5. ✓
- Result card (tramerli value headline, current price, ratio %, current tramer, warnings) → Task 6. ✓
- tr-TR currency/percent formatting → Task 2. ✓
- Page state/flow, Hesapla gating, loading, error → Task 7. ✓
- Vitest + RTL tests for format/api/components/flow → Tasks 2–7. ✓
- Dockerfile + compose frontend service + README → Task 8. ✓
- Day-1 no auth/saving → none added. ✓

**Deviation from spec (note):** vehicle brand/model/year use native `<select>` instead of shadcn `Select` — better mobile UX for long (208 brand / ~33k model) lists and reliable in jsdom tests. shadcn is used for button/input/card/alert/label. Functionally identical to the approved design.

**Placeholder scan:** No TBD/TODO; every code step has complete code.

**Type consistency:** `Brand`, `Model`, `Tramer`, `CalcRequest`, `CalcResult` defined in Task 3 and used identically in Tasks 4–7. `VehicleSelection` defined in Task 4 and consumed in Task 7. `formatCurrency`/`formatPercent` (Task 2) used in Task 6. Component prop shapes (`onChange` signatures) match between definition and page usage.
