import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getModels, calculate } from "@/lib/api";

describe("api client", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("getModels calls the right URL and returns json", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ code: 1, name: "X" }],
    });
    vi.stubGlobal("fetch", fetchMock);

    const models = await getModels(3);

    expect(fetchMock).toHaveBeenCalledWith("http://api.test/brands/3/models");
    expect(models).toEqual([{ code: 1, name: "X" }]);
  });

  it("calculate POSTs the payload and returns the result", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        current_price: 2000000,
        total_ratio: 0.1,
        current_tramer: 200000,
        tramerli_value: 1800000,
        warnings: null,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await calculate({
      brand_code: 3,
      model_code: 1,
      year: 2020,
      tramers: [{ date: "2023-06-01", amount: 100000 }],
    });

    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api.test/calculate");
    expect(opts.method).toBe("POST");
    expect(JSON.parse(opts.body).tramers[0].date).toBe("2023-06-01");
    expect(res.tramerli_value).toBe(1800000);
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    );
    await expect(getModels(3)).rejects.toThrow();
  });
});
