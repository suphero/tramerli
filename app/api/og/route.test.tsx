import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
// NOTE: mockImplementation needs a `function` (not an arrow fn) here — under
// vitest 4.x an arrow-function implementation isn't constructible, so the
// route's `new ImageResponse(...)` throws "is not a constructor".
vi.mock("next/og", () => ({
  ImageResponse: vi.fn().mockImplementation(
    function () { return new Response("png-stub", { status: 200, headers: { "content-type": "image/png" } }); }
  ),
}));
vi.mock("@/lib/d1", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@/lib/og/fonts", () => ({ ogFonts: () => [] }));
vi.mock("@/lib/catalog", () => ({ getVehicle: vi.fn(), searchVehicles: vi.fn() }));
vi.mock("@/lib/catalog-service", () => ({ runCalculate: vi.fn() }));
import { GET } from "./route";
import { getVehicle, searchVehicles } from "@/lib/catalog";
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
  it("400 on an empty or out-of-range year, without ever hitting D1", async () => {
    expect((await get("?year=&brand=a&model=b")).status).toBe(400);
    expect((await get("?year=0&brand=a&model=b")).status).toBe(400);
    expect((await get("?year=1899&brand=a&model=b")).status).toBe(400);
    expect((await get("?year=2101&brand=a&model=b")).status).toBe(400);
    expect(getVehicle).not.toHaveBeenCalled();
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
  it("clamps tramers dated before the vehicle year so the og image and leaf hydration agree", async () => {
    const res = await get("?year=2020&brand=alfa-romeo&model=giulia-2-0&t=2015-06-01:50000");
    expect(res.status).toBe(200);
    expect(runCalculate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tramers: [] }));
  });
});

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
  it("200 regardless of junk params tacked onto a preset URL — cache key is canonical", async () => {
    const res1 = await get("?preset=en-yuksek-degerli-araclar&junk=1");
    const res2 = await get("?preset=en-yuksek-degerli-araclar&junk=2");
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(searchVehicles).toHaveBeenCalledTimes(2);
  });
  it("caches under the canonical preset URL, stripped of junk params", async () => {
    const matchMock = vi.fn().mockResolvedValue(undefined);
    const putMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("caches", { default: { match: matchMock, put: putMock } });
    await get("?preset=en-yuksek-degerli-araclar&junk=1&r=42");
    expect(matchMock).toHaveBeenCalledTimes(1);
    const reqArg = matchMock.mock.calls[0][0] as Request;
    expect(reqArg.url.endsWith("/api/og?preset=en-yuksek-degerli-araclar")).toBe(true);
  });
  it("D1 outage on the preset branch falls back to 404, not a crash", async () => {
    vi.mocked(searchVehicles).mockRejectedValueOnce(new Error("d1 down"));
    const res = await get("?preset=reel-degerini-koruyan-araclar");
    expect(res.status).toBe(404);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
