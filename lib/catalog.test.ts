import { describe, it, expect, vi, beforeEach } from "vitest";
import { getVehicle, getCatalogBrands } from "./catalog";

beforeEach(() => { vi.restoreAllMocks(); process.env.API_INTERNAL_URL = "http://backend:8080"; });

describe("catalog client", () => {
  it("getCatalogBrands returns parsed items", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ code: 3, name: "ALFA", slug: "alfa" }]), { status: 200 })));
    const brands = await getCatalogBrands(2020);
    expect(brands[0].slug).toBe("alfa");
    expect((fetch as any).mock.calls[0][0]).toContain("http://backend:8080/catalog/2020");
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
