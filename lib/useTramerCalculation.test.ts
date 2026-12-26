import { StrictMode } from "react";
import { renderHook, waitFor, act } from "@testing-library/react";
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
import { calculate, type CalcResult } from "@/lib/api";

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

  it("ignores an in-flight result (null result, no onResult) if the vehicle becomes not-ready before it resolves", async () => {
    const onResult = vi.fn();
    let resolveCalc!: (v: Awaited<ReturnType<typeof calculate>>) => void;
    vi.mocked(calculate).mockImplementationOnce(
      () => new Promise((resolve) => { resolveCalc = resolve; }),
    );
    const { result, rerender } = renderHook(
      (props: Parameters<typeof useTramerCalculation>[0]) => useTramerCalculation(props),
      { initialProps: { ...ready, onResult } },
    );
    // debounce fires; calculate() is now pending (unresolved). Zamanlayıcı run()'ı
    // tetikleyip setLoading(true) yaptığından bu bekleyişi act ile sar (aksi halde
    // "not wrapped in act" uyarısı).
    await act(async () => {
      await new Promise((r) => setTimeout(r, 360));
    });
    // vehicle becomes not-ready before the response arrives
    rerender({ ...ready, onResult, ready: false });
    // the stale in-flight request resolves only now — çözülüm/settle da act içinde.
    await act(async () => {
      resolveCalc({
        current_price: 500000, total_ratio: 0, current_tramer: 0, value_with_tramer: 500000,
        price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
      });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(result.current.result).toBeNull();
    expect(onResult).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
  });
});

describe("useTramerCalculation initialResult", () => {
  beforeEach(() => vi.clearAllMocks());

  const tramers = [{ date: "2024-01-01", amount: 50000 }];
  const initialResult: CalcResult = {
    current_price: 900000, total_ratio: 0.1, current_tramer: 90000, value_with_tramer: 810000,
    price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
  };
  type Params = Parameters<typeof useTramerCalculation>[0];
  const render = (initialProps: Params, wrapper?: typeof StrictMode) =>
    renderHook((props: Params) => useTramerCalculation(props), { initialProps, wrapper });
  // Debounce süresinden (350 ms) uzun bekler; istek atılacaksa bu sürede atılmış olur.
  const pastDebounce = () => act(() => new Promise<void>((r) => setTimeout(r, 450)));

  it("initialResult varsa açılışta istek atmaz ve sonucu hemen verir", async () => {
    const { result } = render({ ...ready, initialResult });
    expect(result.current).toEqual({ result: initialResult, error: null, loading: false });
    await pastDebounce();
    expect(calculate).not.toHaveBeenCalled();
    expect(result.current.result).toEqual(initialResult);
  });

  it("aynı içerikli yeni bir tramer dizisi istek attırmaz", async () => {
    const { rerender } = render({ ...ready, tramers, initialResult });
    rerender({ ...ready, tramers: tramers.map((t) => ({ ...t })), initialResult });
    await pastDebounce();
    expect(calculate).not.toHaveBeenCalled();
  });

  it("tramer değişince istek atar; başa dönünce de günceli hesaplar", async () => {
    const { result, rerender } = render({ ...ready, initialResult });
    rerender({ ...ready, tramers, initialResult });
    await waitFor(() => expect(result.current.result?.value_with_tramer).toBe(500000));
    expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ tramers }));

    vi.mocked(calculate).mockResolvedValueOnce({ ...initialResult, value_with_tramer: 900000 });
    rerender({ ...ready, tramers: [], initialResult });
    await waitFor(() => expect(result.current.result?.value_with_tramer).toBe(900000));
    expect(calculate).toHaveBeenCalledTimes(2);
    expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({ tramers: [] }));
  });

  it("initialResult dolu tramerlerle geldiyse onResult'ı bir kez çağırır", async () => {
    const onResult = vi.fn();
    render({ ...ready, tramers, initialResult, onResult });
    await pastDebounce();
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith(
      { brand_code: 3, model_code: 520, year: 2020, tramers }, initialResult,
    );
  });

  it("StrictMode'un çift effect'i istek de ikinci onResult da üretmez", async () => {
    const onResult = vi.fn();
    render({ ...ready, tramers, initialResult, onResult }, StrictMode);
    await pastDebounce();
    expect(calculate).not.toHaveBeenCalled();
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it("araç değişirse initialResult kullanılmaz", async () => {
    const { result, rerender } = render({ ...ready, initialResult });
    rerender({ ...ready, modelCode: 521, initialResult });
    expect(result.current.result).toBeNull();
    await waitFor(() => expect(result.current.result?.value_with_tramer).toBe(500000));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ model_code: 521 }));
  });

  it("araç hazır değilken initialResult gösterilmez", () => {
    const { result } = render({ ...ready, ready: false, initialResult });
    expect(result.current.result).toBeNull();
  });
});
