// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("@/lib/d1", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@/lib/catalog-service", () => ({ runCalculate: vi.fn() }));
import { POST } from "./route";
import { runCalculate } from "@/lib/catalog-service";

const CALC_OUT = {
  current_price: 100000, total_ratio: 0.1, current_tramer: 10000, value_with_tramer: 90000,
  price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: [], monthly: [],
};

const post = (body: unknown) =>
  POST(
    new Request("http://x/api/calculate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  );

const validBody = {
  brand_code: 1, model_code: 2, year: 2020,
  tramers: [{ date: "2024-01-15", amount: 5000 }],
};

beforeEach(() => {
  vi.mocked(runCalculate).mockReset().mockResolvedValue(CALC_OUT);
});

describe("calculate route validation", () => {
  it("200 on a valid request", async () => {
    const res = await post(validBody);
    expect(res.status).toBe(200);
  });

  it("400 when a tramer amount is negative — never reaches the service", async () => {
    const res = await post({ ...validBody, tramers: [{ date: "2024-01-15", amount: -5000 }] });
    expect(res.status).toBe(400);
    expect(runCalculate).not.toHaveBeenCalled();
  });

  it("400 when a tramer date is not YYYY-MM-DD", async () => {
    const res = await post({ ...validBody, tramers: [{ date: "15.01.2024", amount: 5000 }] });
    expect(res.status).toBe(400);
    expect(runCalculate).not.toHaveBeenCalled();
  });

  it("400 when a tramer date is not a real calendar date", async () => {
    const res = await post({ ...validBody, tramers: [{ date: "2026-13-01", amount: 5000 }] });
    expect(res.status).toBe(400);
    expect(runCalculate).not.toHaveBeenCalled();
  });
});
