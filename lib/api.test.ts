// @vitest-environment node
import { describe, it, expect, vi, afterEach } from "vitest";
import { getYears, getBrands, getModels, calculate } from "@/lib/api";

describe("api client (year-first)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("getYears calls /years", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [2026, 2012] });
    vi.stubGlobal("fetch", fetchMock);
    const years = await getYears();
    expect(fetchMock).toHaveBeenCalledWith("/api/years");
    expect(years).toEqual([2026, 2012]);
  });

  it("getBrands(year) calls /years/{year}/brands", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ code: 3, name: "ALFA" }] });
    vi.stubGlobal("fetch", fetchMock);
    const brands = await getBrands(2012);
    expect(fetchMock).toHaveBeenCalledWith("/api/years/2012/brands");
    expect(brands).toEqual([{ code: 3, name: "ALFA" }]);
  });

  it("getModels(year, brand) calls /years/{year}/brands/{brand}/models", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ code: 210, name: "147" }] });
    vi.stubGlobal("fetch", fetchMock);
    const models = await getModels(2012, 3);
    expect(fetchMock).toHaveBeenCalledWith("/api/years/2012/brands/3/models");
    expect(models).toEqual([{ code: 210, name: "147" }]);
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    await expect(getYears()).rejects.toThrow();
  });

  it("calculate POSTs the payload", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ current_price: 2, total_ratio: 0, current_tramer: 0, value_with_tramer: 2, warnings: null }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await calculate({ brand_code: 3, model_code: 1, year: 2012, tramers: [] });
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/calculate");
    expect(opts.method).toBe("POST");
  });
});
