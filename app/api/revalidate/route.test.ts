// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
import { POST } from "./route";
import { revalidateTag } from "next/cache";

const req = (token?: string, year = "2024") =>
  new Request(`http://x/api/revalidate?year=${year}`, { method: "POST", headers: token ? { "x-revalidate-token": token } : {} });

describe("revalidate route", () => {
  it("401 without the right token", async () => {
    process.env.REVALIDATE_TOKEN = "secret";
    const res = await POST(req("wrong"));
    expect(res.status).toBe(401);
  });
  it("revalidates the year tag with the right token", async () => {
    process.env.REVALIDATE_TOKEN = "secret";
    const res = await POST(req("secret"));
    expect(res.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith("catalog-2024", "max");
  });
});
