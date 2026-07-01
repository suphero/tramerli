import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("@/lib/d1", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@/lib/catalog-service", () => ({ searchSlugged: vi.fn() }));
import { GET } from "./route";
import { searchSlugged } from "@/lib/catalog-service";

const get = (qs: string) => GET(new Request(`http://x/api/search${qs}`));

beforeEach(() => {
  vi.mocked(searchSlugged).mockReset().mockResolvedValue([]);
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
});
