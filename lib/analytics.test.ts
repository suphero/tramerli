import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trackCalculate, trackShare, trackShareList } from "./analytics";
import type { CalcRequest, CalcResult } from "./api";

const req: CalcRequest = {
  brand_code: 3, model_code: 520, year: 2020, tramers: [{ date: "2024-01-01", amount: 50000 }],
};
const res: CalcResult = {
  current_price: 900000, total_ratio: 0.1, current_tramer: 90000, value_with_tramer: 810000,
  price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-TEST");
  window.dataLayer = [];
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete window.dataLayer;
});

// gtag.js dizi değil `arguments` nesnesi bekler; dizi olarak eklenen olay sessizce yok sayılır.
function onlyEvent(): unknown[] {
  expect(window.dataLayer).toHaveLength(1);
  const entry = window.dataLayer![0];
  expect(Object.prototype.toString.call(entry)).toBe("[object Arguments]");
  return Array.from(entry as ArrayLike<unknown>);
}

describe("GA olayları", () => {
  it("GA olayı dataLayer'a gider", () => {
    trackCalculate(req, res, { brand: "BMW", model: "520I" });
    expect(onlyEvent()).toEqual(["event", "hesapla", {
      vehicle_year: 2020, brand_code: 3, model_code: 520, brand_name: "BMW", model_name: "520I",
      tramer_count: 1, has_tramer: true, value_with_tramer: 810000,
    }]);
  });

  it("paylaşım olayı dataLayer'a gider", () => {
    trackShare("link", { year: 2020, brand: "BMW", model: "520I", tramerCount: 0 });
    expect(onlyEvent()).toEqual(["event", "share_link", {
      vehicle_year: 2020, brand_name: "BMW", model_name: "520I", tramer_count: 0,
    }]);
  });

  it("GA kimliği yoksa olay gitmez", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "");
    trackShareList("link", "x");
    expect(window.dataLayer).toHaveLength(0);
  });

  it("dataLayer yoksa olay düşer; dataLayer yaratılmaz", () => {
    delete window.dataLayer;
    trackShareList("link", "x");
    expect(window.dataLayer).toBeUndefined();
  });
});
