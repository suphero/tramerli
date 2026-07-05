// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("@/lib/d1", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@/lib/catalog-service", () => ({
  searchSlugged: vi.fn(),
  searchAgeModelsSlugged: vi.fn(),
  searchAgeBrandsSlugged: vi.fn(),
}));
import { GET } from "./route";
import { searchSlugged, searchAgeModelsSlugged, searchAgeBrandsSlugged } from "@/lib/catalog-service";

const get = (qs: string) => GET(new Request(`http://x/api/search${qs}`));

beforeEach(() => {
  vi.mocked(searchSlugged).mockReset().mockResolvedValue([]);
  vi.mocked(searchAgeModelsSlugged).mockReset().mockResolvedValue([]);
  vi.mocked(searchAgeBrandsSlugged).mockReset().mockResolvedValue([]);
});

describe("search route validation", () => {
  it("200 on a valid filtered request, filters passed through", async () => {
    const res = await get("?sort=price_asc&year_min=2015&price_max=2000000");
    expect(res.status).toBe(200);
    expect(searchSlugged).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ sort: "price_asc", yearMin: 2015, priceMax: 2000000 })
    );
  });

  it("400 on an unknown sort", async () => {
    const res = await get("?sort=hacked");
    expect(res.status).toBe(400);
  });

  it("400 on a non-numeric filter param — never reaches D1", async () => {
    const res = await get("?price_min=abc");
    expect(res.status).toBe(400);
    expect(searchSlugged).not.toHaveBeenCalled();
  });

  it("400 on a non-integer limit", async () => {
    const res = await get("?limit=3.7");
    expect(res.status).toBe(400);
    expect(searchSlugged).not.toHaveBeenCalled();
  });

  it("age sort: n/m/l defaults + service seçimi", async () => {
    const res = await get("?sort=age_drop_min");
    expect(res.status).toBe(200);
    expect(searchAgeModelsSlugged).toHaveBeenCalledWith(expect.anything(),
      expect.objectContaining({ n: 1, metric: "oran", sort: "age_drop_min", limit: 25, offset: 0 }));
  });

  it("age sort: l=marka brand servisine gider; geçersiz n → 400", async () => {
    await get("?sort=age_drop_max&l=marka&n=3&m=tutar");
    expect(searchAgeBrandsSlugged).toHaveBeenCalledWith(expect.anything(),
      expect.objectContaining({ n: 3, metric: "tutar" }));
    expect((await get("?sort=age_drop_min&n=9")).status).toBe(400);
    expect((await get("?sort=age_drop_min&m=x")).status).toBe(400);
  });

  it("500 tavanı: offset+limit>500 boş dizi", async () => {
    const res = await get("?sort=age_drop_min&offset=500&limit=25");
    expect(await res.json()).toEqual([]);
    expect(searchAgeModelsSlugged).not.toHaveBeenCalled();
  });

  it("basis=usd filtresini kabul eder, geçersiz basis 400", async () => {
    const ok = await get("?sort=retention_desc&basis=usd");
    expect(ok.status).toBe(200);
    const bad = await get("?sort=retention_desc&basis=eur");
    expect(bad.status).toBe(400);
  });
});
