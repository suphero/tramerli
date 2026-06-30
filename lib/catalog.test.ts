import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getVehicle, getCatalogBrands, getCatalogYears } from "./catalog";

beforeEach(() => { vi.restoreAllMocks(); process.env.API_INTERNAL_URL = "http://backend:8080"; });
afterEach(() => { delete process.env.API_INTERNAL_URL; delete process.env.CATALOG_PROXY_KEY; });

describe("catalog client", () => {
  it("sends the x-tramerli-proxy-key header when CATALOG_PROXY_KEY is set (server-side)", async () => {
    process.env.CATALOG_PROXY_KEY = "s3cret";
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify([]), { status: 200 }));
    vi.stubGlobal("fetch", f);
    await getCatalogBrands(2020);
    expect((f.mock.calls[0][1] as RequestInit).headers).toMatchObject({ "x-tramerli-proxy-key": "s3cret" });
  });

  it("omits the proxy-key header when CATALOG_PROXY_KEY is unset (browser path)", async () => {
    delete process.env.CATALOG_PROXY_KEY;
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify([]), { status: 200 }));
    vi.stubGlobal("fetch", f);
    await getCatalogBrands(2020);
    const headers = (f.mock.calls[0][1] as RequestInit).headers as Record<string, string>;
    expect(headers["x-tramerli-proxy-key"]).toBeUndefined();
  });

  it("getCatalogBrands returns parsed items", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ code: 3, name: "ALFA", slug: "alfa" }]), { status: 200 })));
    const brands = await getCatalogBrands(2020);
    expect(brands[0].slug).toBe("alfa");
    expect(vi.mocked(fetch).mock.calls[0][0]).toContain("http://backend:8080/catalog/2020");
  });

  it("getCatalogYears hits /years and dedupes, drops non-integers and sorts ascending", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify([2026, 2012, 2026, 2024]), { status: 200 })));
    const years = await getCatalogYears();
    expect(years).toEqual([2012, 2024, 2026]);
    expect(vi.mocked(fetch).mock.calls[0][0]).toContain("http://backend:8080/years");
  });

  it("getVehicle returns null on 404", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not found", { status: 404 })));
    expect(await getVehicle(2020, "alfa", "nope")).toBeNull();
  });

  it("getVehicle parses the vehicle payload", async () => {
    const payload = { year: 2020, brand: { code: 3, name: "ALFA", slug: "alfa" },
      model: { code: 143, name: "147", slug: "147" }, current_price: 1000000,
      price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2019, 2020] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 })));
    const v = await getVehicle(2020, "alfa", "147");
    expect(v?.current_price).toBe(1000000);
    expect(v?.years).toEqual([2019, 2020]);
  });
});
