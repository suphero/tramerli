// @vitest-environment node
import { describe, expect, it } from "vitest";
import { reduceEvent, report, splitObjects } from "./worker-cpu-routes.mjs";

const IP = "203.0.113.7";
/** `wrangler tail --format json` kaydının biçimi; değerler uydurmadır. */
const event = (path: string, cpuTime?: number, { method = "GET", status = 200 } = {}) => ({
  cpuTime,
  wallTime: 90,
  outcome: "ok",
  logs: [{ message: ["gizli-log {"], level: "log" }],
  event: {
    request: { url: `https://ornek.test${path}`, method, headers: { "cf-connecting-ip": IP, "user-agent": "gizli-tarayici" }, cf: { city: "gizli-sehir" } },
    response: { status },
  },
});

describe("reduceEvent", () => {
  it.each([
    ["/", "/"],
    ["/hesapla", "/hesapla"],
    ["/hesapla/2020", "/hesapla/[year]"],
    ["/hesapla/2020/bmw", "/hesapla/[year]/[brand]"],
    ["/hesapla/2020/bmw/520i", "/hesapla/[year]/[brand]/[model]"],
    ["/hesapla/2020/bmw/520i?_rsc=abc", "/hesapla/[year]/[brand]/[model] (RSC)"],
    ["/hesapla/2020/bmw/520i/fazla", "diğer"],
    ["/hesapla/sitemap/2020.xml", "sitemap/robots"],
    ["/sitemap-pages.xml", "sitemap/robots"],
    ["/robots.txt", "sitemap/robots"],
    ["/bul", "/bul"],
    ["/bul/x", "/bul/*"],
    ["/_next/static/x.js", "/_next/*"],
    ["/api/og?year=2020", "/api/og"],
    ["/api/gizli-yol", "/api/diğer"],
    ["/wp-login.php", "diğer"],
  ])("%s -> %s", (path, route) => {
    expect(reduceEvent(event(path, 12))).toEqual({ route, status: 200, cpuMs: 12 });
  });

  it("GET ve HEAD dışındaki metodu türe ekler, bilinmeyen metodun adını yazmaz", () => {
    expect(reduceEvent(event("/api/calculate", 3, { method: "POST" }))!.route).toBe("POST /api/calculate");
    expect(reduceEvent(event("/", 3, { method: "HEAD" }))!.route).toBe("/");
    expect(reduceEvent(event("/", 3, { method: "GIZLI" }))!.route).toBe("diğer metot /");
  });

  it("yanıtı ya da CPU süresi olmayan isteği de sayar", () => {
    expect(reduceEvent({ event: { request: { url: "https://ornek.test/", method: "GET" } } })).toEqual({ route: "/", status: 0, cpuMs: null });
  });

  it("istek olmayan kaydı atlar", () => {
    for (const other of [null, 5, {}, { event: null }, { event: { cron: "* * * * *" } }, { event: { request: { url: "bozuk" } } }]) {
      expect(reduceEvent(other)).toBeNull();
    }
  });
});

describe("splitObjects", () => {
  it("parça sınırı nereye düşerse düşsün her JSON nesnesini bir kez verir", () => {
    const events = [event("/a{\"}\\", 1), event("/b", 2)];
    const text = `Connected\n${events.map((e) => JSON.stringify(e, null, 2)).join("\n")}\n`;
    for (const size of [1, 7, text.length]) {
      const seen: unknown[] = [];
      const feed = splitObjects((value) => seen.push(value));
      for (let i = 0; i < text.length; i += size) feed(text.slice(i, i + size));
      expect(seen).toEqual(events);
    }
  });

  it("çözülemeyen metni null olarak bildirir", () => {
    const seen: unknown[] = [];
    splitObjects((value) => seen.push(value))("{bozuk}{}");
    expect(seen).toEqual([null, {}]);
  });
});

describe("report", () => {
  const sample = (route: string, cpuMs: number | null, status = 200) => ({ route, status, cpuMs });

  it("route başına toplam, P50 ve P95 verir; en çok CPU harcayan üstte", () => {
    const samples = [
      ...Array.from({ length: 100 }, (_, i) => sample("/x", 100 - i)),
      sample("/y", 7), sample("/y", null, 503),
    ];
    expect(report(samples, 3)).toBe([
      "istek: 102, toplam CPU: 5,1 sn, CPU süresi olmayan: 1, istek olmayan kayıt: 3",
      "tür | istek | P50 ms | P95 ms | toplam sn | pay | durumlar",
      "/x | 100 | 50 | 95 | 5,1 | %99,9 | 200: 100",
      "/y | 2 | 7 | 7 | 0,0 | %0,1 | 200: 1, 503: 1",
    ].join("\n"));
  });

  it("kayıt yokken ve CPU süresi hiç yokken de yazılır", () => {
    expect(report([], 0)).toContain("istek: 0");
    expect(report([sample("/", null)], 0)).toContain("/ | 1 | - | - | 0,0 | %0 | 200: 1");
  });

  it("IP, sorgu, slug, başlık ve log metni çıktıya girmez", () => {
    const samples: NonNullable<ReturnType<typeof reduceEvent>>[] = [];
    const feed = splitObjects((value) => {
      const reduced = reduceEvent(value);
      if (reduced) samples.push(reduced);
    });
    feed(JSON.stringify(event("/hesapla/2020/gizli-marka/gizli-model?t=2024-01-01:98765&e=gizli@ornek.test", 31)));
    feed(JSON.stringify(event("/gizli-yol?token=gizli", 2)));
    expect(samples).toHaveLength(2);
    for (const text of [JSON.stringify(samples), report(samples, 0)]) {
      expect(text).toContain("/hesapla/[year]/[brand]/[model]");
      expect(text).not.toMatch(/gizli|ornek|98765|\?/);
      expect(text).not.toContain(IP);
    }
  });
});
