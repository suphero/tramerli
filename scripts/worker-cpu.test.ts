// @vitest-environment node
import { describe, it, expect } from "vitest";
import { fetchDays, summarize } from "./worker-cpu.mjs";

describe("summarize", () => {
  it("tam günlerin ortalamasını verir", () => {
    expect(summarize([
      { date: "2026-12-20", requests: 100, cpuTimeUs: 6_000_000 },
      { date: "2026-12-21", requests: 300, cpuTimeUs: 6_000_000 },
    ])).toEqual({ days: 2, requestsPerDay: 200, cpuSecondsPerDay: 6, cpuMsPerRequest: 30 });
  });
  it("boş listede sıfır döner", () => {
    expect(summarize([])).toEqual({ days: 0, requestsPerDay: 0, cpuSecondsPerDay: 0, cpuMsPerRequest: 0 });
  });
});

describe("fetchDays", () => {
  const params = { from: "2026-12-20", to: "2026-12-21", token: "gizli-token", accountId: "hesap" };
  const respond = (body: unknown, status = 200) => async () => Response.json(body, { status });

  it("GraphQL satırlarını günlere çevirir", async () => {
    const row = {
      dimensions: { date: "2026-12-20" },
      sum: { requests: 100, cpuTimeUs: 6_000_000 },
      quantiles: { cpuTimeP50: 30_000, cpuTimeP99: 200_000 },
    };
    const body = { data: { viewer: { accounts: [{ workersInvocationsAdaptive: [row] }] } }, errors: null };
    await expect(fetchDays(params, respond(body))).resolves.toEqual([
      { date: "2026-12-20", requests: 100, cpuTimeUs: 6_000_000, cpuTimeP50: 30_000, cpuTimeP99: 200_000 },
    ]);
  });
  it("2xx olmayan yanıtta hata verir", async () => {
    await expect(fetchDays(params, respond({}, 403))).rejects.toThrow("Cloudflare API isteği başarısız: HTTP 403");
  });
  it("GraphQL hatasında mesajı iletir", async () => {
    const body = { data: null, errors: [{ message: "unknown field" }] };
    await expect(fetchDays(params, respond(body))).rejects.toThrow("GraphQL hatası: unknown field");
  });
  it("hesap bulunamazsa hata verir", async () => {
    const body = { data: { viewer: { accounts: [] } }, errors: null };
    await expect(fetchDays(params, respond(body))).rejects.toThrow("Hesap bulunamadı");
  });
  it("bağlantı hatasında token'ı sızdırmaz", async () => {
    const fail = async () => {
      throw new TypeError(`"Bearer ${params.token}" is an invalid header value.`);
    };
    const error = await fetchDays(params, fail).catch((e: Error) => e);
    expect((error as Error).message).toBe("Cloudflare API'ye bağlanılamadı.");
  });
});
