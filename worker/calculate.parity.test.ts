// @vitest-environment node
// Aynı isteği bugünkü TS route'una ve gerçek WASM'a verir. Gövde ayrıştırılıp karşılaştırılır:
// Blood `0` yerine `0.0` yazar.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadBlood, skipRealWasm } from "../test-support/blood-wasm";
import { addPrice, addVehicle, makeCatalogD1 } from "../test-support/catalog-d1";
import { securityHeaders } from "../test-support/security-headers";
import { bloodInput } from "./blood";

const current = vi.hoisted(() => ({ d1: undefined as unknown }));
vi.mock("@/lib/d1", () => ({ getDb: () => current.d1 }));
import { POST } from "@/app/api/calculate/route";
import type { CalcOut } from "@/lib/catalog-service";

const NOW = Date.UTC(2026, 5, 15);
const assets = { css: [], js: [], ga_id: "" };
const base = { brand_code: 3, model_code: 520, year: 2020 };
const may = { date: "2026-05-10", amount: 10000 };

let d1: ReturnType<typeof makeCatalogD1>;
let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  current.d1 = d1 = makeCatalogD1();
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  expect(error).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

const request = (body: string, init: RequestInit = {}) =>
  new Request("https://tramerli.com/api/calculate", { method: "POST", body, ...init });

async function runBlood(req: Request, { blood } = loadBlood()) {
  return blood.run(await bloodInput(req, assets, NOW), d1 as unknown as D1Database);
}

const bodyOf = async (res: Response) => (await res.json()) as CalcOut & { error: string };
const summary = async (res: Response | null) =>
  res && { status: res.status, headers: Object.fromEntries(res.headers), body: await bodyOf(res) };

/** İki uygulamanın aynı yanıtı verdiğini doğrular ve o yanıtı döner. */
async function same(req: Request) {
  const [ts, blood] = [(await summary(await POST(req.clone() as Request)))!, await summary(await runBlood(req))];
  // Next bu başlıkları route'un yanıtına sonradan ekler.
  expect(blood).toEqual({ ...ts, headers: { ...ts.headers, ...(await securityHeaders()) } });
  return ts;
}

describe.skipIf(skipRealWasm)("/api/calculate TS ile eşit", () => {
  it.each([
    ["tramer yok", base, 200],
    ["tek tramer", { ...base, tramers: [may] }, 200],
    ["aynı araçta birkaç tramer", { ...base, tramers: [may, { date: "2026-04-30", amount: 7 }, { date: "2026-06-01", amount: 33333.33 }] }, 200],
    ["veriden eski tarih", { ...base, tramers: [{ date: "1999-01-01", amount: 10000 }, may, { date: "2001-02-03", amount: 5 }] }, 200],
    ["veriden yeni tarih", { ...base, tramers: [{ date: "2031-01-01", amount: 10000 }] }, 200],
    ["fiyattan büyük tutar", { ...base, tramers: [{ ...may, amount: 1e9 }] }, 200],
    ["çok büyük tutar", { ...base, tramers: Array(3).fill({ ...may, amount: 1e308 }) }, 200],
    ["kesirli tutar", { ...base, tramers: [{ ...may, amount: 1500.75 }] }, 200],
    ["sıfır tutar", { ...base, tramers: [{ ...may, amount: 0 }] }, 200],
    ["50 tramer", { ...base, tramers: Array(50).fill({ ...may, amount: 123.45 }) }, 200],
    ["tramers null", { ...base, tramers: null }, 200],
    ["fazladan alan", { ...base, tramers: [{ ...may, id: "x" }], extra: { a: [1] } }, 200],
    ["olmayan model", { ...base, model_code: 999999 }, 404],
    ["i64'e sığmayan kod", { ...base, model_code: 1e300 }, 404],
    ["negatif yıl", { ...base, year: -2020 }, 404],
    ["metin yıl", { ...base, year: "2020" }, 400],
    ["kesirli yıl", { ...base, year: 2020.5 }, 400],
    ["olmayan gün", { ...base, tramers: [{ ...may, date: "2023-02-29" }] }, 400],
    ["saatli tarih", { ...base, tramers: [{ ...may, date: "2026-05-10T00:00" }] }, 400],
    ["negatif tutar", { ...base, tramers: [{ ...may, amount: -1 }] }, 400],
    ["metin tutar", { ...base, tramers: [{ ...may, amount: "1" }] }, 400],
    ["tutar yok", { ...base, tramers: [{ date: may.date }] }, 400],
    ["tarih yok", { ...base, tramers: [{ amount: 1 }] }, 400],
    ["null kayıt", { ...base, tramers: [null] }, 400],
    ["dizi olmayan tramers", { ...base, tramers: { 0: may } }, 400],
    ["false tramers", { ...base, tramers: false }, 400],
    ["boş nesne", {}, 400],
    ["dizi", [base], 400],
    ["sayı", 5, 400],
    ["51 tramer", { ...base, tramers: Array(51).fill({ ...may, amount: 1 }) }, 400],
    ["51 tramer, biri geçersiz", { ...base, tramers: [...Array(50).fill(may), { ...may, amount: -1 }] }, 400],
  ])("%s", async (_ad, body, status) => {
    expect((await same(request(JSON.stringify(body)))).status).toBe(status);
  });

  it.each([
    ["boş gövde", "", 400],
    ["yarım JSON", '{"brand_code":3', 400],
    ["JSON'dan sonra fazlalık", `${JSON.stringify(base)} x`, 400],
    ["sonsuza taşan tutar", '{"brand_code":3,"model_code":520,"year":2020,"tramers":[{"date":"2026-05-10","amount":1e999}]}', 400],
    ["sonsuza taşan yıl", '{"brand_code":3,"model_code":520,"year":1e999}', 400],
    ["üslü ve .0'lı tam sayılar", '{"brand_code":3.0,"model_code":5.2e2,"year":2020}', 200],
    ["yinelenen anahtarda sonuncusu geçerli", '{"brand_code":3,"model_code":520,"year":1,"year":2020}', 200],
    ["kaçışlı anahtar", '{"brand_code":3,"model_code":520,"\\u0079ear":2020}', 200],
    ["baştaki BOM", `\uFEFF${JSON.stringify(base)}`, 200],
  ])("ham gövde: %s", async (_ad, body, status) => {
    expect((await same(request(body))).status).toBe(status);
  });

  it("65536 bayttan büyük content-length 400 alır", async () => {
    const body = JSON.stringify(base);
    expect((await same(request(body, { headers: { "content-length": "65537" } }))).body).toEqual({ error: "invalid body" });
    expect((await same(request(body, { headers: { "content-length": "65536" } }))).status).toBe(200);
  });

  it("uyarılar TS ile aynı sırada: önce tarih, sonra oran", async () => {
    const { body } = await same(request(JSON.stringify({ ...base, tramers: [{ date: "1999-01-01", amount: 1e9 }] })));
    expect(body.warnings).toEqual([
      "tramer date 1999-01-01 precedes available data; used earliest known price",
      "total tramer ratio exceeds 100%; value clamped to 0",
    ]);
  });

  it("fiyatı 0 olan ay atlanır ve uyarı verir", async () => {
    addVehicle(d1, { brand: 7, model: 2, year: 2020 }, [100000, 0, 120000]);
    const { body } = await same(request(JSON.stringify({ brand_code: 7, model_code: 2, year: 2020, tramers: [may] })));
    expect(body.warnings).toEqual(["a tramer had no valid insurance price at its date and was skipped"]);
  });

  // 2026-06-01: iki dönemin bitişi, fiyatsız günlerin başı. 2026-07-01: son dönemin bitişi.
  it.each(["2026-05-15", "2026-05-25", "2026-06-10", "2026-04-20", "2026-06-01", "2026-07-01"])("dönemleri çakışan fiyatlarda %s için aynı fiyatı seçer", async (date) => {
    const vehicle = { brand: 7, model: 8, year: 2020 };
    // Aynı gün başlayan iki dönem, iç içe geçen bir dönem ve arada fiyatsız günler.
    [["2026-05-10", "2026-05-20"], ["2026-05-01", "2026-06-01"], ["2026-05-10", "2026-06-01"], ["2026-06-05", "2026-07-01"]]
      .forEach(([from, to], i) => addPrice(d1, vehicle, { period: 202605 + i, from, to, price: 1000 * (i + 1) }));
    await same(request(JSON.stringify({ brand_code: 7, model_code: 8, year: 2020, tramers: [{ date, amount: 100 }] })));
  });

  it("başka model yıllarının fiyatlarını kullanmaz; güncel fiyat en yüksek değil en yeni olandır", async () => {
    const months = [[202601, "2026-01-01", "2026-02-01"], [202605, "2026-05-01", "2026-06-01"], [202606, "2026-06-01", "2026-07-01"]] as const;
    for (const year of [2019, 2020, 2021]) {
      for (const [i, [period, from, to]] of months.entries()) {
        if (year !== 2020 || i > 0) addPrice(d1, { brand: 7, model: 5, year }, { period, from, to, price: year * 100 - i * 1000 });
      }
    }
    const { body } = await same(request(JSON.stringify({
      brand_code: 7, model_code: 5, year: 2020, tramers: [{ date: "2026-01-15", amount: 100 }, { date: "2026-06-15", amount: 100 }],
    })));
    expect(body.current_price).toBe(200000);
  });

  it("çıktı ilk arabelleğe sığmayan uzun geçmişte de eşit", async () => {
    const vehicle = { brand: 7, model: 9, year: 2020 };
    for (let i = 0; i < 6000; i++) addPrice(d1, vehicle, { period: i, from: "2026-05-01", to: "2026-06-01", price: 500000 + i });

    const { body } = await same(request(JSON.stringify({ brand_code: 7, model_code: 9, year: 2020, tramers: [may] })));
    expect(body.monthly).toHaveLength(6000);
    expect(JSON.stringify(body).length).toBeGreaterThan(256 * 1024);
  });
});

describe.skipIf(skipRealWasm)("/api/calculate davranışı", () => {
  it("yalnızca fiyat geçmişini, tek turda ister", async () => {
    const batch = vi.spyOn(d1, "batch");
    await runBlood(request(JSON.stringify({ ...base, tramers: [{ date: "1999-01-01", amount: 1 }, may] })));
    expect(batch.mock.calls.map(([statements]) => statements.length)).toEqual([1]);
  });

  it("sorgu başarısızsa 503 döner", async () => {
    vi.spyOn(d1, "batch").mockRejectedValueOnce(new Error("D1 yok"));
    const res = await runBlood(request(JSON.stringify(base)));
    expect([res!.status, res!.headers.get("cache-control")]).toEqual([503, "no-store"]);
    expect(error).toHaveBeenCalledOnce();
    error.mockClear();
  });

  it("aynı örnekte 20 paralel istek kendi aracının sonucunu alır", async () => {
    const models = Array.from({ length: 20 }, (_, i) => 1000 + i);
    for (const model of models) addVehicle(d1, { brand: 7, model, year: 2020 }, [model, model * 2, model * 3]);
    const loaded = loadBlood();

    const bodies = await Promise.all(models.map(async (model) => {
      const body = JSON.stringify({ brand_code: 7, model_code: model, year: 2020, tramers: [{ date: "1999-01-01", amount: 1 }] });
      return bodyOf((await runBlood(request(body), loaded))!);
    }));

    expect(bodies.map((body) => body.current_price)).toEqual(models.map((model) => model * 3));
    expect(bodies.map((body) => body.total_ratio)).toEqual(models.map((model) => 1 / model)); // En eski fiyat `model`.
    expect(bodies.map((body) => body.monthly.map((month) => month.tramersiz))).toEqual(models.map((model) => [model, model * 2, model * 3]));
    expect(loaded.instantiate).toHaveBeenCalledOnce();
  });

  it("sorgu ve yanıt üreten çağrılarda bellek büyümez", async () => {
    const loaded = loadBlood();
    const run = (i: number) => runBlood(request(JSON.stringify({ ...base, tramers: Array(i % 50).fill(may) })), loaded);

    for (let i = 0; i < 50; i++) await run(i);
    const warm = loaded.memoryBytes();
    for (let i = 0; i < 1000; i++) await run(i);

    expect(loaded.memoryBytes()).toBe(warm);
    expect(loaded.instantiate).toHaveBeenCalledOnce();
  });

  it("POST dışındaki metotları ve başka yolları almaz", async () => {
    const url = "https://tramerli.com/api/calculate";
    for (const method of ["GET", "HEAD", "PUT", "OPTIONS"]) expect(await runBlood(new Request(url, { method }))).toBeNull();
    for (const path of ["/", "s", "/x"]) {
      expect(await runBlood(new Request(url + path, { method: "POST", body: JSON.stringify(base) }))).toBeNull();
    }
  });
});

// Blood'ın bilerek ayrıldığı yerler.
describe.skipIf(skipRealWasm)("/api/calculate TS'ten farklı", () => {
  it("null gövde: TS fırlatır (500), Blood 400 döner", async () => {
    await expect(POST(request("null"))).rejects.toThrow(TypeError);
    expect(await summary(await runBlood(request("null")))).toMatchObject({ status: 400, body: { error: "invalid body" } });
  });

  it("başlıksız büyük gövde: TS kabul eder, Blood 400 döner", async () => {
    const body = JSON.stringify(base) + " ".repeat(65536);
    expect((await POST(request(body))).status).toBe(200);
    expect(await summary(await runBlood(request(body)))).toMatchObject({ status: 400, body: { error: "invalid body" } });
  });

  it("128'den derin JSON: TS kabul eder, Blood 400 döner", async () => {
    const body = JSON.stringify(base).replace("{", `{"extra":${"[".repeat(200)}${"]".repeat(200)},`);
    expect((await POST(request(body))).status).toBe(200);
    expect((await runBlood(request(body)))?.status).toBe(400);
  });
});
