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
