# Hesapla Sayfası UX İyileştirmeleri Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hesapla'nın iki yüzeyinde (boş `/hesapla` ve araç-özel slug sayfası) sonucu otomatik göster, butonu yalnızca tramer satırı varken göster, tramersiz dili sadeleştir, aylık tabloyu katla ve ekranı iki bölmeye al.

**Architecture:** Otomatik (debounce'lu) hesaplama mantığı tek bir paylaşılan hook'a (`useTramerCalculation`) taşınır; her iki sayfa onu kullanır. Görsel değişiklikler paylaşılan `ResultCard` ve `ValueChart` bileşenlerinde yapılır, böylece iki sayfaya da yansır. Düzen, `lg:` kırılımında iki sütunlu (sol girdi / sağ çıktı) hâle gelir.

**Tech Stack:** Next.js 16.2.9, React 19, TypeScript, Tailwind v4, recharts, vitest + @testing-library/react.

## Global Constraints

- Tüm kullanıcıya görünen metin **Türkçe**'dir; mevcut ton korunur.
- Yeni backend/endpoint yok; yalnızca mevcut `calculate()` / `getPriceHistory()` kullanılır.
- `calculate()` çağrıları **debounce edilir (350 ms)** ve **request-id guard**'ı ile yarış koşulları engellenir (son istek kazanır).
- Analytics (`trackCalculate`) yalnızca **`req.tramers.length > 0`** olduğunda gönderilir — boş (sadece güncel değer) otomatik hesaplamalar GA'yı şişirmesin.
- Hook'lar koşullu/erken `return`'den **önce** çağrılır (rules-of-hooks).
- Test komutu: `npm test` (vitest run). Tek dosya: `npx vitest run <path>`.
- Commit mesajları sonunda: `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`

---

### Task 1: ResultCard — tramersizken "Güncel değer"

**Files:**
- Modify: `components/ResultCard.tsx`
- Test: `components/ResultCard.test.tsx` (create)

**Interfaces:**
- Consumes: `CalcResult` from `@/lib/api` (alanlar: `current_price`, `total_ratio`, `current_tramer`, `value_with_tramer`, `price_valid_from`, `price_valid_to`, `warnings`).
- Produces: `ResultCard` aynı prop imzası (`{ result: CalcResult }`) — çağıranlar değişmez. İçeride `hasTramer = result.total_ratio > 0` türetilir; false ise başlık "Güncel değer" ve breakdown gizli.

- [ ] **Step 1: Write the failing test**

Create `components/ResultCard.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ResultCard } from "./ResultCard";
import type { CalcResult } from "@/lib/api";

// price_valid_to uzak gelecekte → "eski fiyat" uyarısı tetiklenmesin (saat bağımsız).
const base: Omit<CalcResult, "total_ratio" | "current_tramer" | "value_with_tramer"> = {
  current_price: 500000,
  price_valid_from: "2026-06-01",
  price_valid_to: "2099-01-01",
  warnings: null,
};

describe("ResultCard", () => {
  it("shows 'Güncel değer' and hides the breakdown when no tramer applied", () => {
    render(<ResultCard result={{ ...base, total_ratio: 0, current_tramer: 0, value_with_tramer: 500000 }} />);
    expect(screen.getByText(/Güncel değer/i)).toBeInTheDocument();
    expect(screen.queryByText(/Tramersiz değeri/i)).toBeNull();
    expect(screen.queryByText(/Tramer etkisi/i)).toBeNull();
  });

  it("shows the tramer breakdown when a tramer is applied", () => {
    render(<ResultCard result={{ ...base, total_ratio: 0.25, current_tramer: 125000, value_with_tramer: 375000 }} />);
    expect(screen.getByText(/Tramersiz değeri/i)).toBeInTheDocument();
    expect(screen.getByText(/Tramer etkisi/i)).toBeInTheDocument();
    expect(screen.getByText(/375\.000/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/ResultCard.test.tsx`
Expected: FAIL — ilk test "Güncel değer" bulamaz (başlık hâlâ "Aracınızın tramerli değeri"), breakdown her zaman render olduğu için `queryByText` null dönmez.

- [ ] **Step 3: Implement the conditional wording**

In `components/ResultCard.tsx`, replace the header block and the `<dl>` block. The component becomes:

```tsx
export function ResultCard({ result }: { result: CalcResult }) {
  const stale = isPriceStale(result.price_valid_to, new Date());
  const hasTramer = result.total_ratio > 0;
  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {hasTramer ? "Aracınızın tramerli değeri" : "Güncel değer"}
            </p>
            <p className="text-4xl font-bold tracking-tight text-foreground tabular-nums">
              {formatCurrency(result.value_with_tramer)}
            </p>
            <p className="text-xs text-muted-foreground">
              {hasTramer ? "Tramer düşülmüş güncel piyasa değeri" : "Güncel piyasa değeri · TSB kasko"}
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-gold px-2 py-0.5 text-[11px] font-semibold text-gold-foreground">
            RESMÎ TSB
          </span>
        </div>

        {hasTramer && (
          <dl className="text-sm">
            <div className="flex justify-between gap-4 border-t border-border py-2">
              <dt className="text-muted-foreground">Tramersiz değeri</dt>
              <dd className="font-semibold tabular-nums">
                {formatCurrency(result.current_price)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-border py-2">
              <dt className="text-muted-foreground">
                Tramer etkisi ({formatPercent(result.total_ratio)})
              </dt>
              <dd className="font-semibold tabular-nums text-destructive">
                −{formatCurrency(result.current_tramer)}
              </dd>
            </div>
          </dl>
        )}

        {stale && (
          <Alert variant="destructive">
            <AlertDescription>
              Bu fiyat en güncel aya ait olmayabilir; sistemdeki en son veri{" "}
              {formatMonthYear(result.price_valid_from)} dönemine ait.
            </AlertDescription>
          </Alert>
        )}

        <div className="rounded-lg border border-border bg-muted/60 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">
            <span aria-hidden="true">⛨</span> Kaynak:{" "}
            <span className="font-semibold text-foreground">TSB Kasko Değer Listesi</span> ·{" "}
            {formatPriceValidity(result.price_valid_from, result.price_valid_to)}
          </p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            Bu bir tahmindir; referans değerdir, kesin değer için ekspertiz yaptırın.
          </p>
        </div>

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

Run: `npx vitest run components/ResultCard.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add components/ResultCard.tsx components/ResultCard.test.tsx
git commit -m "feat(result): tramersizken 'Güncel değer' başlığı, breakdown gizli

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: ValueChart — katlanır aylık tablo (varsayılan kapalı)

**Files:**
- Modify: `components/ValueChart.tsx`
- Test: `components/ValueChart.test.tsx` (create)

**Interfaces:**
- Consumes: `MonthPrice[]` (`history`), `MonthValue[]` (`series?`) from `@/lib/api`.
- Produces: `ValueChart` aynı prop imzası. Grafik her zaman görünür; tablo "Detay göster"/"Detayı gizle" butonuyla açılır, **varsayılan kapalı**.

- [ ] **Step 1: Write the failing test**

Create `components/ValueChart.test.tsx`:

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ValueChart } from "./ValueChart";

const history = [
  { period: "2024-01-01", price: 1000000, valid_from: "2024-01-01", valid_to: "2024-02-01" },
  { period: "2024-02-01", price: 900000, valid_from: "2024-02-01", valid_to: "2024-03-01" },
];

describe("ValueChart monthly table", () => {
  it("hides the table by default and reveals it on 'Detay göster'", () => {
    render(<ValueChart history={history} />);
    expect(screen.queryByText(/Ocak 2024/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.getByText(/Ocak 2024/i)).toBeInTheDocument();
    expect(screen.getByText(/Şubat 2024/i)).toBeInTheDocument();
  });

  it("toggles the button label when expanded", () => {
    render(<ValueChart history={history} />);
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.getByRole("button", { name: /detayı gizle/i })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run components/ValueChart.test.tsx`
Expected: FAIL — tablo şu an varsayılan açık olduğundan "Ocak 2024" hemen görünür (`queryByText` null dönmez) ve "Detay göster" butonu yok.

- [ ] **Step 3: Add the collapsible toggle**

In `components/ValueChart.tsx`:

1. Update the import line to include `useState`:

```tsx
"use client";

import { useState } from "react";
```

2. Inside `ValueChart`, declare the state **before** the early return (rules-of-hooks):

```tsx
export function ValueChart({
  history,
  series,
}: {
  history: MonthPrice[];
  series?: MonthValue[];
}) {
  const [showTable, setShowTable] = useState(false);
  if (!history || history.length < 2) return null;
```

3. Replace the `<table>…</table>` block (after the chart `<div>`) with a toggle button plus a conditionally-rendered table:

```tsx
      <button
        type="button"
        onClick={() => setShowTable((v) => !v)}
        aria-expanded={showTable}
        className="mt-3 text-sm font-medium text-primary hover:underline"
      >
        {showTable ? "Detayı gizle" : "Detay göster"}
      </button>

      {showTable && (
        <table className="mt-3 w-full text-sm">
          <caption className="sr-only">Aylara göre değer</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-1.5 font-medium">Dönem</th>
              <th className="py-1.5 text-right font-medium">Tramersiz</th>
              {hasTramerli && <th className="py-1.5 text-right font-medium">Tramerli</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.period} className="border-b border-border/60">
                <td className="py-1.5 text-muted-foreground">{formatMonthYear(r.period)}</td>
                <td className="py-1.5 text-right tabular-nums">{formatCurrency(r.tramersiz)}</td>
                {hasTramerli && (
                  <td className="py-1.5 text-right tabular-nums text-gold-deep">
                    {r.tramerli != null ? formatCurrency(r.tramerli) : "—"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
```

(The `rows`, `hasTramerli`, `values`, `yDomain` computations and the chart `<div>` above stay unchanged.)

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run components/ValueChart.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add components/ValueChart.tsx components/ValueChart.test.tsx
git commit -m "feat(chart): aylık değer tablosunu 'Detay göster' ile katla (varsayılan kapalı)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: useTramerCalculation hook (paylaşılan otomatik hesaplama)

**Files:**
- Create: `lib/useTramerCalculation.ts`
- Test: `lib/useTramerCalculation.test.ts` (create)

**Interfaces:**
- Consumes: `calculate`, `Tramer`, `CalcResult`, `CalcRequest` from `@/lib/api`.
- Produces:
  ```ts
  type UseTramerCalculationParams = {
    ready: boolean;
    brandCode: number | null;
    modelCode: number | null;
    year: number | null;
    tramers: Tramer[];
    onResult?: (req: CalcRequest, res: CalcResult) => void;
  };
  function useTramerCalculation(params: UseTramerCalculationParams): {
    result: CalcResult | null;
    loading: boolean;
    error: string | null;
    recalc: () => void; // debounce'u atlayıp anında hesaplar (buton için)
  };
  ```
  Davranış: `ready` true + kodlar dolu olunca, `tramers` içeriği değiştikçe 350 ms debounce'la `calculate()` çağırır; `ready` false olunca `result`'ı `null`'a çeker. Başarılı her hesaplamadan sonra `onResult(req, res)` çağrılır.

- [ ] **Step 1: Write the failing test**

Create `lib/useTramerCalculation.test.ts`:

```ts
import { renderHook, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/api", async (orig) => {
  const actual = await orig<typeof import("@/lib/api")>();
  return {
    ...actual,
    calculate: vi.fn(async () => ({
      current_price: 500000, total_ratio: 0, current_tramer: 0, value_with_tramer: 500000,
      price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
    })),
  };
});

import { useTramerCalculation } from "./useTramerCalculation";
import { calculate } from "@/lib/api";

const ready = { ready: true, brandCode: 3, modelCode: 520, year: 2020, tramers: [] };

describe("useTramerCalculation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("auto-calculates (debounced) when ready, even with no tramers", async () => {
    const { result } = renderHook(() => useTramerCalculation(ready));
    await waitFor(() => expect(result.current.result).not.toBeNull());
    expect(calculate).toHaveBeenCalledWith(
      expect.objectContaining({ brand_code: 3, model_code: 520, year: 2020 }),
    );
  });

  it("does not calculate while not ready", async () => {
    renderHook(() => useTramerCalculation({ ...ready, ready: false }));
    await new Promise((r) => setTimeout(r, 500));
    expect(calculate).not.toHaveBeenCalled();
  });

  it("invokes onResult after a successful calculation", async () => {
    const onResult = vi.fn();
    renderHook(() => useTramerCalculation({ ...ready, onResult }));
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(1));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/useTramerCalculation.test.ts`
Expected: FAIL — modül yok (`Cannot find module './useTramerCalculation'`).

- [ ] **Step 3: Implement the hook**

Create `lib/useTramerCalculation.ts`:

```ts
import { useCallback, useEffect, useRef, useState } from "react";
import { calculate, type Tramer, type CalcResult, type CalcRequest } from "@/lib/api";

const DEBOUNCE_MS = 350;

type UseTramerCalculationParams = {
  ready: boolean;
  brandCode: number | null;
  modelCode: number | null;
  year: number | null;
  tramers: Tramer[];
  onResult?: (req: CalcRequest, res: CalcResult) => void;
};

export function useTramerCalculation({
  ready,
  brandCode,
  modelCode,
  year,
  tramers,
  onResult,
}: UseTramerCalculationParams) {
  const [result, setResult] = useState<CalcResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reqId = useRef(0);
  // En güncel girdileri ref'te tut: recalc() çağrıldığında stale closure yakalamasın.
  const latest = useRef({ ready, brandCode, modelCode, year, tramers, onResult });
  latest.current = { ready, brandCode, modelCode, year, tramers, onResult };

  const run = useCallback(async () => {
    const { ready, brandCode, modelCode, year, tramers, onResult } = latest.current;
    if (!ready || brandCode === null || modelCode === null || year === null) return;
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const req: CalcRequest = { brand_code: brandCode, model_code: modelCode, year, tramers };
      const res = await calculate(req);
      if (id !== reqId.current) return; // daha yeni bir istek başladı
      setResult(res);
      onResult?.(req, res);
    } catch (e) {
      if (id === reqId.current) setError(e instanceof Error ? e.message : "Bir hata oluştu");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  // tramers dizisinin kimliği her render'da değişebilir; içeriğe göre stabil bir
  // anahtar kullanarak gereksiz/sonsuz yeniden hesaplamayı önle.
  const tramersKey = JSON.stringify(tramers);

  useEffect(() => {
    if (!ready || brandCode === null || modelCode === null || year === null) {
      setResult(null);
      setError(null);
      return;
    }
    const t = setTimeout(run, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [ready, brandCode, modelCode, year, tramersKey, run]);

  return { result, loading, error, recalc: run };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/useTramerCalculation.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/useTramerCalculation.ts lib/useTramerCalculation.test.ts
git commit -m "feat(calc): debounce'lu otomatik hesaplama için useTramerCalculation hook'u

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: TramerRows — satır sayısını ebeveyne bildir

**Files:**
- Modify: `components/TramerRows.tsx`

**Interfaces:**
- Consumes: aynı (`vehicleYear`, `onChange`).
- Produces: yeni opsiyonel prop `onRowCountChange?: (count: number) => void`. Satır sayısı her değiştiğinde çağrılır. Buton görünürlüğü bu sinyale bağlanacak (Task 5 & 6). `useState` setter'ı (stabil) geçileceğinden döngü riski yok.

- [ ] **Step 1: Add the prop and effect**

In `components/TramerRows.tsx`, extend the props type and add a reporting effect. Change the signature:

```tsx
export function TramerRows({
  vehicleYear,
  onChange,
  onRowCountChange,
}: {
  vehicleYear: number | null;
  onChange: (tramers: Tramer[]) => void;
  onRowCountChange?: (count: number) => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const nextId = useRef(0);
  const years = selectableYears(vehicleYear);
```

Then, right after the existing `useEffect` that calls `onChange`, add:

```tsx
  // Buton görünürlüğü "tramer satırı var mı" sinyaline bağlı (geçerli tramer
  // sayısına değil — boş satır da butonu görünür kılar).
  useEffect(() => {
    onRowCountChange?.(rows.length);
  }, [rows.length, onRowCountChange]);
```

- [ ] **Step 2: Verify existing tests still pass**

Run: `npx vitest run components/VehicleCalculator.test.tsx app/hesapla/page.test.tsx`
Expected: PASS for the unchanged assertions (prop is optional; behavior unchanged where it's not passed). If any pre-existing failures appear, they belong to Tasks 5/6 and are addressed there — re-run after those tasks.

- [ ] **Step 3: Commit**

```bash
git add components/TramerRows.tsx
git commit -m "feat(tramer): satır sayısını onRowCountChange ile ebeveyne bildir

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Boş /hesapla sayfası — otomatik sonuç, koşullu buton, iki bölmeli düzen

**Files:**
- Modify: `app/hesapla/page.tsx`
- Test: `app/hesapla/page.test.tsx`

**Interfaces:**
- Consumes: `useTramerCalculation` (Task 3), `TramerRows.onRowCountChange` (Task 4), güncellenmiş `ResultCard`/`ValueChart` (Tasks 1-2).
- Produces: kullanıcı-görünür davranış: araç seçilince sonuç otomatik görünür; "Hesapla" butonu yalnızca tramer satırı varken görünür; desktop'ta iki sütun.

- [ ] **Step 1: Update the tests first**

In `app/hesapla/page.test.tsx`, replace the second `it(...)` block ("selects a vehicle, calculates, and shows the result") with two tests, and keep the first URL test unchanged:

```tsx
  it("auto-shows the result once a full vehicle is selected (no button click)", async () => {
    render(<Page />);
    await selectFullVehicle();
    await waitFor(() => screen.getByText(/381\.938/));
  });

  it("shows the Hesapla button only after a tramer row is added", async () => {
    render(<Page />);
    await selectFullVehicle();
    expect(screen.queryByRole("button", { name: /hesapla/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /tramer ekle/i }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /hesapla/i })).toBeInTheDocument(),
    );
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/hesapla/page.test.tsx`
Expected: FAIL — auto-show testi mevcut kodda buton tıklaması olmadan sonucu göstermez; buton testi de mevcut kodda butonu her zaman gösterdiği için ilk `queryByRole(... /hesapla/i)` null dönmez.

- [ ] **Step 3: Rewrite the page**

Replace the entire body of `app/hesapla/page.tsx` with:

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";
import { TramerRows } from "@/components/TramerRows";
import { ResultCard } from "@/components/ResultCard";
import { ValueChart } from "@/components/ValueChart";
import { getPriceHistory, type Tramer, type CalcRequest, type CalcResult, type MonthPrice } from "@/lib/api";
import { useTramerCalculation } from "@/lib/useTramerCalculation";
import { trackCalculate } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function Page() {
  const [vehicle, setVehicle] = useState<VehicleSelection>({
    brandCode: null,
    modelCode: null,
    year: null,
    brandSlug: null,
    modelSlug: null,
    brandName: null,
    modelName: null,
  });

  useEffect(() => {
    const { year, brandSlug, modelSlug } = vehicle;
    if (year && brandSlug && modelSlug) {
      window.history.replaceState(null, "", `/hesapla/${year}/${brandSlug}/${modelSlug}`);
    } else if (window.location.pathname !== "/hesapla") {
      window.history.replaceState(null, "", "/hesapla");
    }
  }, [vehicle]);

  const [history, setHistory] = useState<MonthPrice[]>([]);
  useEffect(() => {
    const { year, brandSlug, modelSlug } = vehicle;
    if (!(year && brandSlug && modelSlug)) return;
    let active = true;
    getPriceHistory(year, brandSlug, modelSlug)
      .then((h) => active && setHistory(h))
      .catch(() => active && setHistory([]));
    return () => {
      active = false;
    };
  }, [vehicle]);

  const [tramers, setTramers] = useState<Tramer[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const onTramersChange = useCallback((t: Tramer[]) => setTramers(t), []);

  const ready =
    vehicle.brandCode !== null && vehicle.modelCode !== null && vehicle.year !== null;

  const onResult = useCallback(
    (req: CalcRequest, res: CalcResult) => {
      if (req.tramers.length > 0) {
        trackCalculate(req, res, { brand: vehicle.brandName, model: vehicle.modelName });
      }
    },
    [vehicle.brandName, vehicle.modelName],
  );

  const { result, loading, error, recalc } = useTramerCalculation({
    ready,
    brandCode: vehicle.brandCode,
    modelCode: vehicle.modelCode,
    year: vehicle.year,
    tramers,
    onResult,
  });

  return (
    <main className="mx-auto w-full max-w-xl lg:max-w-4xl p-4 sm:p-6">
      <header className="mb-5 space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Aracınız kaç para eder?
        </h1>
        <p className="text-sm text-muted-foreground">
          Aracınızı seçin, varsa tramer oranınızı ekleyin.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 lg:items-start">
        {/* Girdiler */}
        <div className="space-y-5">
          <Card>
            <CardContent className="space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span aria-hidden="true">🚗</span> Aracınız
              </div>
              <VehicleSelect
                onChange={(v) => setVehicle(v)}
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span aria-hidden="true">🛠️</span> Tramer kayıtları
                </div>
                <span className="text-xs text-muted-foreground">opsiyonel</span>
              </div>
              <TramerRows
                vehicleYear={vehicle.year}
                onChange={onTramersChange}
                onRowCountChange={setRowCount}
              />
            </CardContent>
          </Card>

          {rowCount > 0 && (
            <Button
              onClick={recalc}
              disabled={loading}
              className="h-12 w-full text-base shadow-[0_6px_16px_rgba(30,58,95,0.18)]"
            >
              {loading ? "Hesaplanıyor…" : "Hesapla"}
            </Button>
          )}
        </div>

        {/* Çıktılar */}
        <div className="space-y-5">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {result && <ResultCard result={result} />}
          {ready ? (
            <ValueChart history={history} series={result?.monthly} />
          ) : (
            <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Aracınızı seçin — değer ve grafik burada görünecek.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
```

Note: the old `setResult(null)` calls on vehicle/tramer change are gone — the hook clears `result` when `ready` is false and recomputes (debounced) whenever the vehicle or tramer set changes, so the result never lags the inputs.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/hesapla/page.test.tsx`
Expected: PASS (3 tests: URL sync, auto-show result, conditional button).

- [ ] **Step 5: Commit**

```bash
git add app/hesapla/page.tsx app/hesapla/page.test.tsx
git commit -m "feat(hesapla): otomatik sonuç + koşullu buton + iki bölmeli düzen (boş sayfa)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Slug sayfası — VehicleCalculator otomatik sonuç + iki bölme; tekrar eden değer kutusunu kaldır

**Files:**
- Modify: `components/VehicleCalculator.tsx`
- Modify: `app/hesapla/[year]/[brand]/[model]/page.tsx`
- Test: `components/VehicleCalculator.test.tsx`

**Interfaces:**
- Consumes: `useTramerCalculation` (Task 3), `TramerRows.onRowCountChange` (Task 4), güncellenmiş `ResultCard`/`ValueChart` (Tasks 1-2).
- Produces: slug sayfasında açılışta sonuç kartı (eski-fiyat uyarısı dâhil) otomatik görünür; ayrı "Güncel piyasa değeri" kutusu kaldırılır; tramer satırı varken "Hesapla" görünür.

- [ ] **Step 1: Update the VehicleCalculator tests first**

In `components/VehicleCalculator.test.tsx`:

(a) Replace the first test ("calculates for the fixed car using its codes") — drop the button click, expect the auto-call:

```tsx
it("auto-calculates for the fixed car using its codes on mount", async () => {
  render(<VehicleCalculator year={2020} brand={{ code: 3, name: "BMW", slug: "bmw" }} model={{ code: 520, name: "520I", slug: "520i" }} />);
  await waitFor(() => expect(calculate).toHaveBeenCalledWith(
    expect.objectContaining({ brand_code: 3, model_code: 520, year: 2020 })));
});
```

(b) Update the price-history table test to open the detail toggle first (the table is now collapsed by default):

```tsx
  it("renders the price-history table from the priceHistory prop", () => {
    render(
      <VehicleCalculator
        year={2024}
        brand={{ code: 3, name: "ALFA", slug: "alfa" }}
        model={{ code: 143, name: "147", slug: "147" }}
        priceHistory={history}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.getByText(/Ocak 2024/i)).toBeInTheDocument();
    expect(screen.getByText(/Şubat 2024/i)).toBeInTheDocument();
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run components/VehicleCalculator.test.tsx`
Expected: FAIL — auto-calc testi mevcut kodda buton tıklaması olmadan `calculate`'i çağırmaz; tablo testi "Detay göster" butonunu bulamaz (henüz yok).

- [ ] **Step 3: Rewrite VehicleCalculator**

Replace the entire body of `components/VehicleCalculator.tsx` with:

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { TramerRows } from "@/components/TramerRows";
import { ResultCard } from "@/components/ResultCard";
import { ValueChart } from "@/components/ValueChart";
import {
  getPriceHistory,
  type Tramer,
  type CalcRequest,
  type CalcResult,
  type MonthPrice,
} from "@/lib/api";
import { useTramerCalculation } from "@/lib/useTramerCalculation";
import { trackCalculate } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

type BrandProp = { code: number; name: string; slug: string };
type ModelProp = { code: number; name: string; slug: string };

interface VehicleCalculatorProps {
  year: number;
  brand: BrandProp;
  model: ModelProp;
  priceHistory?: MonthPrice[];
}

export function VehicleCalculator({ year, brand, model, priceHistory }: VehicleCalculatorProps) {
  const [tramers, setTramers] = useState<Tramer[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const [history, setHistory] = useState<MonthPrice[]>(priceHistory ?? []);

  useEffect(() => {
    if (priceHistory && priceHistory.length > 0) return;
    let active = true;
    getPriceHistory(year, brand.slug, model.slug)
      .then((h) => active && setHistory(h))
      .catch(() => active && setHistory([]));
    return () => {
      active = false;
    };
  }, [year, brand.slug, model.slug, priceHistory]);

  const onTramersChange = useCallback((t: Tramer[]) => setTramers(t), []);

  const onResult = useCallback(
    (req: CalcRequest, res: CalcResult) => {
      if (req.tramers.length > 0) {
        trackCalculate(req, res, { brand: brand.name, model: model.name });
      }
    },
    [brand.name, model.name],
  );

  const { result, loading, error, recalc } = useTramerCalculation({
    ready: true,
    brandCode: brand.code,
    modelCode: model.code,
    year,
    tramers,
    onResult,
  });

  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 lg:items-start">
      {/* Girdiler */}
      <div className="space-y-5">
        <Card>
          <CardContent className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span aria-hidden="true">🛠️</span> Tramer kayıtları
              </div>
              <span className="text-xs text-muted-foreground">opsiyonel</span>
            </div>
            <TramerRows
              vehicleYear={year}
              onChange={onTramersChange}
              onRowCountChange={setRowCount}
            />
          </CardContent>
        </Card>

        {rowCount > 0 && (
          <Button
            onClick={recalc}
            disabled={loading}
            className="h-12 w-full text-base shadow-[0_6px_16px_rgba(30,58,95,0.18)]"
          >
            {loading ? "Hesaplanıyor…" : "Hesapla"}
          </Button>
        )}
      </div>

      {/* Çıktılar */}
      <div className="space-y-5">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {result && <ResultCard result={result} />}
        <ValueChart history={history} series={result?.monthly} />
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Remove the redundant current-value box on the slug page**

In `app/hesapla/[year]/[brand]/[model]/page.tsx`, delete this `<section>` (currently lines 103-113):

```tsx
      <section className="rounded-xl border border-border bg-card p-4 space-y-1">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          Güncel piyasa değeri
        </p>
        <p className="text-4xl font-bold text-foreground tracking-tight">
          {formatCurrency(v.current_price)}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatPriceValidity(v.price_valid_from, v.price_valid_to)}
        </p>
      </section>
```

Then fix the now-unused imports on line 7: `formatPriceValidity` is no longer used in this file (`formatCurrency` is still used in `generateMetadata`; `formatMonthYear` is still used in the header prose). Change the import to:

```tsx
import { formatCurrency, formatMonthYear } from "@/lib/format";
```

Also widen the page container so the calculator's two-pane layout has room on desktop. Change the `<main>` opening tag (currently line 73) from:

```tsx
    <main className="mx-auto w-full max-w-xl space-y-5 p-4 sm:p-6">
```

to:

```tsx
    <main className="mx-auto w-full max-w-xl lg:max-w-4xl space-y-5 p-4 sm:p-6">
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run components/VehicleCalculator.test.tsx app/hesapla/[year]/[brand]/[model]/page.test.tsx`
Expected: PASS. (The slug `page.test.tsx` keeps passing — it mocks `VehicleCalculator`, the "Başka bir araç hesapla" link and the `/Haziran 2026 dönemi/i` header text are untouched by the removed box.)

- [ ] **Step 6: Commit**

```bash
git add components/VehicleCalculator.tsx "app/hesapla/[year]/[brand]/[model]/page.tsx" components/VehicleCalculator.test.tsx
git commit -m "feat(hesapla): slug sayfasında otomatik sonuç + iki bölme; tekrar eden değer kutusunu kaldır

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Tam doğrulama (test + lint + build)

**Files:** — (yalnızca doğrulama)

- [ ] **Step 1: Run the full test suite**

Run: `npm test`
Expected: PASS — tüm dosyalar yeşil. Özellikle: `ResultCard.test.tsx`, `ValueChart.test.tsx`, `useTramerCalculation.test.ts`, `app/hesapla/page.test.tsx`, `components/VehicleCalculator.test.tsx`, slug `page.test.tsx`.

- [ ] **Step 2: Lint**

Run: `npm run lint`
Expected: hata yok. (Özellikle `[model]/page.tsx` içinde kullanılmayan import kalmadığını doğrular.)

- [ ] **Step 3: Build**

Run: `npm run build`
Expected: başarılı derleme.

- [ ] **Step 4: Final commit (if lint/build produced fixes)**

```bash
git add -A
git commit -m "chore(hesapla): UX iyileştirmeleri sonrası lint/build doğrulaması

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

(If steps 1-3 are clean with nothing to stage, skip this commit.)

---

## Self-Review

**Spec coverage:**
- Boş sayfa: araç seçilince sonuç kartı + grafik → Task 5 ✓
- Boş sayfa: tek ekran / minimum scroll (iki bölme) → Task 5 ✓
- Slug: fiyat eskiyse uyarı → otomatik ResultCard (stale alert içinde) Task 6 + ResultCard Task 1 ✓
- Her durum: buton yalnızca tramer eklenince görünür, ekleme/silmede otomatik hesap, hepsi silinince gizli → Tasks 3,4,5,6 ✓
- Her durum: aylık tablo katlanır, varsayılan kapalı → Task 2 ✓
- Her durum: tramersizken "Güncel değer", diğer satırlar gizli → Task 1 ✓
- Slug: tekrar eden değer kutusu kaldırıldı → Task 6 ✓

**Placeholder scan:** Tüm kod blokları tam; TBD/TODO yok.

**Type consistency:** `useTramerCalculation` dönüşü `{ result, loading, error, recalc }` — Tasks 5 & 6'da aynı isimlerle tüketiliyor. `onRowCountChange: (count: number) => void` — Task 4'te tanımlı, 5 & 6'da `setRowCount` (uyumlu) geçiliyor. `onResult: (req: CalcRequest, res: CalcResult) => void` — hook imzası ile çağıranlar uyumlu. `ResultCard`/`ValueChart` prop imzaları değişmedi.
