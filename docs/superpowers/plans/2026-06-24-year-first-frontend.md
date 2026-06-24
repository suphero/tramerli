# Year-First Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the calculator select the vehicle **year first** (top), then brand, then model — driven by the new year-first backend API — so brand/model lists shrink.

**Architecture:** `lib/api.ts` switches to the year-first endpoints; `VehicleSelect` reorders its three native selects to Year → Brand → Model with the cascade flowing downward; the page (`app/hesapla/page.tsx`) is unchanged (same `VehicleSelection` shape and `ready` gate) — only its test updates the select order.

**Tech Stack:** Next.js 16, TypeScript, Tailwind, Vitest + React Testing Library.

## Global Constraints

- API (new contract): `GET /years` → `number[]`; `GET /years/{year}/brands` → `[{code,name}]`; `GET /years/{year}/brands/{brand}/models` → `[{code,name}]`; `POST /calculate` UNCHANGED.
- `VehicleSelection = {brandCode:number|null, modelCode:number|null, year:number|null}` UNCHANGED.
- Select order top→bottom: **Yıl, Marka, Model**. Year enabled on load; Brand disabled until a year; Model disabled until a brand.
- Preserve the request-id race guards, error messages, and the page's clear-on-change behavior.
- The calculate payload still sends `{brand_code, model_code, year, tramers}`.

---

### Task 1: Year-first API client

**Files:**
- Modify: `lib/api.ts`
- Test: `lib/api.test.ts`

**Interfaces:**
- Produces: `getYears(): Promise<number[]>` (GET `/years`); `getBrands(year: number): Promise<Brand[]>` (GET `/years/{year}/brands`); `getModels(year: number, brandCode: number): Promise<Model[]>` (GET `/years/{year}/brands/{brandCode}/models`). `Brand`/`Model`/`Tramer`/`CalcRequest`/`CalcResult`/`calculate` UNCHANGED.

- [ ] **Step 1: Update `lib/api.test.ts`**

Replace the `getModels`/URL test cases so they assert the new URLs. Use this test body (keep the existing `calculate` and non-ok tests):
```ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getYears, getBrands, getModels, calculate } from "@/lib/api";

describe("api client (year-first)", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("getYears calls /years", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [2026, 2012] });
    vi.stubGlobal("fetch", fetchMock);
    const years = await getYears();
    expect(fetchMock).toHaveBeenCalledWith("http://api.test/years");
    expect(years).toEqual([2026, 2012]);
  });

  it("getBrands(year) calls /years/{year}/brands", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ code: 3, name: "ALFA" }] });
    vi.stubGlobal("fetch", fetchMock);
    const brands = await getBrands(2012);
    expect(fetchMock).toHaveBeenCalledWith("http://api.test/years/2012/brands");
    expect(brands).toEqual([{ code: 3, name: "ALFA" }]);
  });

  it("getModels(year, brand) calls /years/{year}/brands/{brand}/models", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ code: 210, name: "147" }] });
    vi.stubGlobal("fetch", fetchMock);
    const models = await getModels(2012, 3);
    expect(fetchMock).toHaveBeenCalledWith("http://api.test/years/2012/brands/3/models");
    expect(models).toEqual([{ code: 210, name: "147" }]);
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    await expect(getYears()).rejects.toThrow();
  });

  it("calculate POSTs the payload", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ current_price: 2, total_ratio: 0, current_tramer: 0, tramerli_value: 2, warnings: null }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await calculate({ brand_code: 3, model_code: 1, year: 2012, tramers: [] });
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api.test/calculate");
    expect(opts.method).toBe("POST");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- lib/api.test.ts`
Expected: FAIL — `getYears` currently takes args / hits old URLs.

- [ ] **Step 3: Replace the three exported fetch functions in `lib/api.ts`**

Replace `getBrands`, `getModels`, `getYears` with:
```ts
export function getYears(): Promise<number[]> {
  return getJSON<number[]>("/years");
}

export function getBrands(year: number): Promise<Brand[]> {
  return getJSON<Brand[]>(`/years/${year}/brands`);
}

export function getModels(year: number, brandCode: number): Promise<Model[]> {
  return getJSON<Model[]>(`/years/${year}/brands/${brandCode}/models`);
}
```
(Leave `baseUrl`, `getJSON`, `calculate`, and all types unchanged.)

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- lib/api.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/api.ts lib/api.test.ts
git commit -m "feat: year-first API client (/years, /years/{year}/brands, .../models)"
```

---

### Task 2: VehicleSelect — Year → Brand → Model

**Files:**
- Modify: `components/VehicleSelect.tsx`
- Test: `components/VehicleSelect.test.tsx`

**Interfaces:**
- Consumes: `getYears`, `getBrands`, `getModels` (Task 1).
- Produces: `VehicleSelect({onChange})` rendering Yıl, Marka, Model (in that order). `VehicleSelection` unchanged.

- [ ] **Step 1: Update `components/VehicleSelect.test.tsx`**

Replace the mock + cascade test:
```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { VehicleSelect } from "@/components/VehicleSelect";

vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012, 2011]),
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
}));

describe("VehicleSelect (year-first)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cascades year -> brand -> model and reports the selection", async () => {
    const onChange = vi.fn();
    render(<VehicleSelect onChange={onChange} />);

    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });
    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));

    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "3" } });
    await waitFor(() => screen.getByRole("option", { name: "147" }));

    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "210" } });

    expect(onChange).toHaveBeenLastCalledWith({ brandCode: 3, modelCode: 210, year: 2012 });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- components/VehicleSelect.test.tsx`
Expected: FAIL — current component loads brands on mount and cascades brand→model→year.

- [ ] **Step 3: Replace `components/VehicleSelect.tsx`**

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { getYears, getBrands, getModels, type Brand, type Model } from "@/lib/api";
import { NativeSelect } from "@/components/NativeSelect";

export type VehicleSelection = {
  brandCode: number | null;
  modelCode: number | null;
  year: number | null;
};

export function VehicleSelect({
  onChange,
}: {
  onChange: (sel: VehicleSelection) => void;
}) {
  const [years, setYears] = useState<number[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [brandCode, setBrandCode] = useState<number | null>(null);
  const [modelCode, setModelCode] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Request-id guards to discard stale async resolutions.
  const yearReqId = useRef(0);
  const brandReqId = useRef(0);

  useEffect(() => {
    getYears().then(setYears).catch(() => setYears([]));
  }, []);

  async function onYear(value: string) {
    const y = value ? Number(value) : null;
    setYear(y);
    setBrandCode(null);
    setModelCode(null);
    setBrands([]);
    setModels([]);
    setError(null);
    onChange({ brandCode: null, modelCode: null, year: y });
    if (y !== null) {
      const reqId = ++yearReqId.current;
      try {
        const result = await getBrands(y);
        if (reqId === yearReqId.current) setBrands(result);
      } catch {
        if (reqId === yearReqId.current) {
          setBrands([]);
          setError("Markalar yüklenemedi. Lütfen tekrar deneyin.");
        }
      }
    }
  }

  async function onBrand(value: string) {
    const code = value ? Number(value) : null;
    setBrandCode(code);
    setModelCode(null);
    setModels([]);
    setError(null);
    onChange({ brandCode: code, modelCode: null, year });
    if (code !== null && year !== null) {
      const reqId = ++brandReqId.current;
      try {
        const result = await getModels(year, code);
        if (reqId === brandReqId.current) setModels(result);
      } catch {
        if (reqId === brandReqId.current) {
          setModels([]);
          setError("Modeller yüklenemedi. Lütfen tekrar deneyin.");
        }
      }
    }
  }

  function onModel(value: string) {
    const code = value ? Number(value) : null;
    setModelCode(code);
    onChange({ brandCode, modelCode: code, year });
  }

  return (
    <div className="space-y-2.5">
      <NativeSelect
        aria-label="Yıl"
        value={year ?? ""}
        onChange={(e) => onYear(e.target.value)}
      >
        <option value="">Yıl seçin</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </NativeSelect>

      <NativeSelect
        aria-label="Marka"
        value={brandCode ?? ""}
        disabled={year === null}
        onChange={(e) => onBrand(e.target.value)}
      >
        <option value="">{year === null ? "Önce yıl seçin" : "Marka seçin"}</option>
        {brands.map((b) => (
          <option key={b.code} value={b.code}>
            {b.name}
          </option>
        ))}
      </NativeSelect>

      <NativeSelect
        aria-label="Model"
        value={modelCode ?? ""}
        disabled={brandCode === null}
        onChange={(e) => onModel(e.target.value)}
      >
        <option value="">{brandCode === null ? "Önce marka seçin" : "Model seçin"}</option>
        {models.map((m) => (
          <option key={m.code} value={m.code}>
            {m.name}
          </option>
        ))}
      </NativeSelect>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- components/VehicleSelect.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/VehicleSelect.tsx components/VehicleSelect.test.tsx
git commit -m "feat: VehicleSelect selects year first, then brand, then model"
```

---

### Task 3: Page test update + build + live e2e

**Files:**
- Modify: `app/hesapla/page.test.tsx`

**Interfaces:**
- Consumes: the updated VehicleSelect + api.
- Produces: a green suite + verified live UI.

- [ ] **Step 1: Update `app/hesapla/page.test.tsx`**

Update the mock and the select order (Yıl → Marka → Model). Replace the mock block and the flow test's select sequence:
```tsx
vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012]),
  getBrands: vi.fn(async () => [{ code: 3, name: "ALFA" }]),
  getModels: vi.fn(async () => [{ code: 210, name: "147" }]),
  calculate: vi.fn(async () => ({
    current_price: 513536,
    total_ratio: 0.2562,
    current_tramer: 131598,
    tramerli_value: 381938,
    warnings: null,
  })),
}));
```
And in the "selects a vehicle, calculates" test, replace the select sequence with:
```tsx
    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });
    await waitFor(() => screen.getByRole("option", { name: "ALFA" }));
    fireEvent.change(screen.getByLabelText("Marka"), { target: { value: "3" } });
    await waitFor(() => screen.getByRole("option", { name: "147" }));
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "210" } });

    fireEvent.click(screen.getByRole("button", { name: /hesapla/i }));
    await waitFor(() => screen.getByText(/381\.938/));
    expect(screen.getByText("Aracınızın tramerli değeri")).toBeInTheDocument();
```
(The "Hesapla disabled until full vehicle" test stays — it only checks the button is disabled before selection; no change needed beyond it still rendering. If it waited on a brand option, change that wait to the year option `2012`.)

- [ ] **Step 2: Run the full suite**

Run: `npm test`
Expected: PASS (api, VehicleSelect, page flow, plus the unchanged format/result/tramer/landing tests).

- [ ] **Step 3: Build**

Run: `npm run build`
Expected: succeeds.

- [ ] **Step 4: Commit**

```bash
git add app/hesapla/page.test.tsx
git commit -m "test: hesapla flow selects year first"
```

- [ ] **Step 5: Live e2e — rebuild and check the year-first form**

Run (from the `kaskom/` container root; backend already on the new contract):
```bash
cd /Users/suphero/Projects/suphero/kaskom
docker compose up -d --build frontend
```
Then open `http://localhost:3000/hesapla` and confirm: the **Yıl** select is at the top and enabled; picking a year enables and loads **Marka**; picking a brand loads a smaller **Model** list; selecting all three + Hesapla shows the result card.
Expected: the year-first cascade works end-to-end against the live backend.

---

## Self-Review

**Spec coverage:** year-first API client → Task 1; Year→Brand→Model VehicleSelect (Yıl on top, cascade downward, race guards, errors) → Task 2; page test + build + live e2e → Task 3. ✓

**Placeholder scan:** No TBD/TODO; complete code in each step. ✓

**Type consistency:** `getYears(): Promise<number[]>`, `getBrands(year)`, `getModels(year, brand)` defined in Task 1 and consumed in Task 2. `VehicleSelection` shape unchanged → `app/hesapla/page.tsx` needs no change (only its test). aria-labels "Yıl"/"Marka"/"Model" used consistently by component and page tests.
