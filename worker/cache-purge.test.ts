// @vitest-environment node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { latestPricePeriod } from "@/lib/db";
import { currentYear, isPriceStale } from "@/lib/format";
import { makeTestD1 } from "@/test-support/d1-sqlite.mjs";
import { purgeReasons, purgeWhenDue, requestPurge, type DataState } from "./cache-purge";
import { createHandler, type Fetcher } from "./handler";

const HOUR = 3_600_000;
const at = (iso: string) => Date.parse(iso);
/** Hiçbir olayın olmadığı durum: içe aktarma eski, kur fiyatlarla aynı ayda. */
const quiet: DataState = { importedAt: "2026-12-05 05:24:49", pricePeriod: 202612, fxPeriod: 202612 };

afterEach(() => vi.restoreAllMocks());

describe("purgeReasons", () => {
  it("olay yoksa boş döner", () => {
    expect(purgeReasons(at("2026-12-26T12:00:00Z"), quiet)).toEqual([]);
  });

  // imported_at bölgesiz UTC metnidir; yerel saat sanılırsa bu sınırlar saat farkı kadar kayar.
  it.each([
    ["2026-12-26T05:24:48Z", []],
    ["2026-12-26T05:24:49Z", ["import"]],
    ["2026-12-26T06:00:00Z", ["import"]],
    ["2026-12-26T08:00:00Z", ["import"]],
    ["2026-12-26T08:24:49Z", []],
  ])("içe aktarmadan sonraki 3 saat: %s -> %j", (now, expected) => {
    expect(purgeReasons(at(now), { ...quiet, importedAt: "2026-12-26 05:24:49" })).toEqual(expected);
  });

  // Testler UTC'de koşar ve bir thread saat dilimini değiştiremez; yerel saat hatasını yalnızca ayrı bir süreç gösterir.
  it("imported_at başka bir saat diliminde de UTC okunur", () => {
    const script = `const { purgeReasons } = await import(process.argv[1]);
      const state = { importedAt: "2026-12-26 05:24:49", pricePeriod: 202612, fxPeriod: 202612 };
      console.log(purgeReasons(Date.parse("2026-12-26T06:00:00Z"), state).join());`;
    const moduleUrl = pathToFileURL(path.resolve(__dirname, "cache-purge.ts")).href;
    const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", script, moduleUrl], {
      env: { ...process.env, TZ: "America/New_York" }, encoding: "utf8",
    });
    expect(out.trim()).toBe("import");
  });

  it.each(["", "26.12.2026", "2026-12-26T05:24:49+03:00", "2026-13-45 05:24:49"])(
    "okunamayan imported_at sessizce atlanmaz: %j",
    (importedAt) => {
      expect(() => purgeReasons(at("2026-12-26T06:00:00Z"), { ...quiet, importedAt })).toThrow("imported_at");
    },
  );

  // İçe aktarma 4 Ocak 05:24:49'da; 3 gün 7 Ocak 05:24:49'da dolar.
  it.each([
    ["2027-01-04T06:00:00Z", ["import"]], // pencerenin içinde ikinci bir neden yazılmaz
    ["2027-01-04T09:00:00Z", []],
    ["2027-01-05T05:00:00Z", []],
    ["2027-01-05T06:00:00Z", ["import_retry"]],
    ["2027-01-05T07:00:00Z", []],
    ["2027-01-06T06:00:00Z", ["import_retry"]],
    ["2027-01-07T06:00:00Z", []],
  ])("içe aktarmadan sonraki 3 gün 06:00 UTC'de yine temizlenir: %s -> %j", (now, expected) => {
    const state = { importedAt: "2027-01-04 05:24:49", pricePeriod: 202701, fxPeriod: 202701 };
    expect(purgeReasons(at(now), state)).toEqual(expected);
  });

  it.each([
    ["2027-01-04 06:00:01", "2027-01-07T06:00:00Z", ["import_retry"]],
    ["2027-01-04 06:00:00", "2027-01-07T06:00:00Z", []],
  ])("3 günün sınırı: %s, %s -> %j", (importedAt, now, expected) => {
    expect(purgeReasons(at(now), { importedAt, pricePeriod: 202701, fxPeriod: 202701 })).toEqual(expected);
  });

  it.each([
    ["2026-12-02T05:59:59Z", []],
    ["2026-12-02T06:00:00Z", ["fx_month_closed"]],
    ["2026-12-02T08:59:59Z", ["fx_month_closed"]],
    ["2026-12-02T09:00:00Z", []],
    ["2027-01-02T06:00:00Z", ["fx_month_closed"]],
  ])("ayın 2'si, biten ayın kuru: %s -> %j", (now, expected) => {
    expect(purgeReasons(at(now), { ...quiet, importedAt: "2026-11-05 05:24:49" })).toEqual(expected);
  });

  it.each([
    [202612, 202611, ["fx_behind"]],
    [202612, null, ["fx_behind"]],
    [202612, 202612, []],
    [202612, 202701, []],
    [202701, 202612, ["fx_behind"]],
    [null, null, []],
  ])("fiyat ayı %s, kur ayı %s -> %j", (pricePeriod, fxPeriod, expected) => {
    expect(purgeReasons(at("2026-12-26T12:00:00Z"), { ...quiet, pricePeriod, fxPeriod })).toEqual(expected);
  });

  // Yeni ayda fiyatı olmayan araçlar önceki ayın valid_to'suyla kalır; hangi ay olursa olsun rozet 11'inde değişir.
  it.each(["2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01"])(
    "isPriceStale'in değiştiği an kapsanır: valid_to %s",
    (validTo) => {
      const flip = at(`${validTo.slice(0, 8)}11T00:00:00Z`);
      expect([isPriceStale(validTo, new Date(flip - 1)), isPriceStale(validTo, new Date(flip))]).toEqual([false, true]);

      expect(purgeReasons(flip - 1, quiet)).toEqual([]);
      expect(purgeReasons(flip, quiet)).toEqual(["badge"]);
      expect(purgeReasons(flip + 3 * HOUR - 1, quiet)).toEqual(["badge"]);
      expect(purgeReasons(flip + 3 * HOUR, quiet)).toEqual([]);
    },
  );

  it("currentYear'ın değiştiği an, İstanbul'da yılbaşı, kapsanır", () => {
    const flip = at("2026-12-31T21:00:00Z");
    expect([currentYear(flip - 1), currentYear(flip)]).toEqual([2026, 2027]);

    expect(purgeReasons(flip - 1, quiet)).toEqual([]);
    expect(purgeReasons(flip, quiet)).toEqual(["new_year"]);
    expect(purgeReasons(flip + 3 * HOUR - 1, quiet)).toEqual(["new_year"]);
    expect(purgeReasons(flip + 3 * HOUR, quiet)).toEqual([]);
  });

  it("aynı anda birden çok neden bildirilir", () => {
    const state = { importedAt: "2027-01-11 00:10:00", pricePeriod: 202701, fxPeriod: 202612 };
    expect(purgeReasons(at("2027-01-11T01:00:00Z"), state)).toEqual(["import", "badge", "fx_behind"]);
  });
});

describe.each(["wrangler.jsonc", "wrangler.preview.jsonc"])("%s", (file) => {
  it("temizleme her saat başı çalışır; 3 saatlik pencere buna göre seçildi", () => {
    const config = readFileSync(path.resolve(__dirname, "..", file), "utf8");
    expect(config).toMatch(/"triggers":\s*\{\s*"crons":\s*\["0 \* \* \* \*"\]\s*\}/);
  });
});

const schema = ["0001_init.sql", "0009_fx_index.sql"]
  .map((file) => readFileSync(path.resolve(__dirname, "../d1/migrations", file), "utf8"))
  .join("\n");

type TestDb = D1Database & { _sqlite: { exec(sql: string): void } };
const testDb = (seed = "") => makeTestD1(schema, (db: { exec(sql: string): void }) => db.exec(seed)) as unknown as TestDb;
const cacheWith = (purge: CacheContext["purge"]) => ({ purge: vi.fn(purge) });
const ok = async () => ({ success: true, errors: [] });

describe("purgeWhenDue", () => {
  const now = at("2026-12-26T06:00:00Z");
  const imported = `INSERT INTO source_files (year, month, revision, file_name, row_count, imported_at)
                    VALUES (2026, 12, 1, 'x', 1, '2026-12-26 05:24:49'), (2026, 11, 1, 'x', 1, '2026-11-04 05:24:49');
                    INSERT INTO fx_index VALUES (202611, 42), (202612, 43);`;
  const log = () => vi.spyOn(console, "log").mockImplementation(() => {});
  const error = () => vi.spyOn(console, "error").mockImplementation(() => {});

  it("neden varsa her şeyi temizler ve nedeni günlüğe yazar", async () => {
    const [cache, logged] = [cacheWith(ok), log()];
    await purgeWhenDue(now, testDb(imported), cache);

    expect(cache.purge).toHaveBeenCalledExactlyOnceWith({ purgeEverything: true });
    expect(logged).toHaveBeenCalledExactlyOnceWith("cache_purged", "import");
  });

  it("eski bir ayın yeniden içe aktarılması da temizler", async () => {
    log();
    const cache = cacheWith(ok);
    const db = testDb(`${imported} UPDATE source_files SET imported_at = '2026-12-05 05:24:49' WHERE month = 12;
                       UPDATE source_files SET imported_at = '2026-12-26 05:30:00' WHERE month = 11;`);
    await purgeWhenDue(now, db, cache);

    expect(cache.purge).toHaveBeenCalledOnce();
  });

  it("neden yoksa temizlemez", async () => {
    const cache = cacheWith(ok);
    await purgeWhenDue(at("2026-12-26T12:00:00Z"), testDb(imported), cache);

    expect(cache.purge).not.toHaveBeenCalled();
  });

  it("kur fiyat ayının gerisindeyse temizler", async () => {
    const [cache, logged] = [cacheWith(ok), log()];
    await purgeWhenDue(at("2026-12-26T12:00:00Z"), testDb(`${imported} DELETE FROM fx_index WHERE period = 202612;`), cache);

    expect(cache.purge).toHaveBeenCalledOnce();
    expect(logged).toHaveBeenCalledWith("cache_purged", "fx_behind");
  });

  it.each([
    ["success: false", async () => ({ success: false, errors: [{ code: 1, message: "rate limited" }] }), "rate limited"],
    ["reddedilen istek", async () => { throw new Error("ağ hatası"); }, "ağ hatası"],
  ])("başarısız temizleme günlüğe yazılır ve çalışmayı başarısız kılar: %s", async (_ad, purge, message) => {
    const [logged, failed] = [log(), error()];
    await expect(purgeWhenDue(now, testDb(imported), cacheWith(purge))).rejects.toThrow(message);

    expect(failed).toHaveBeenCalledExactlyOnceWith("cache_purge_failed", "import", expect.stringContaining(message));
    expect(logged).not.toHaveBeenCalled();
  });

  it.each([
    ["temizleme gerekirken", now],
    ["temizleme gerekmezken de", at("2026-12-26T12:00:00Z")],
  ])("ctx.cache yoksa çalışma başarısız olur: %s", async (_ad, time) => {
    const failed = error();
    await expect(purgeWhenDue(time, testDb(imported), undefined)).rejects.toThrow("ctx.cache");

    expect(failed).toHaveBeenCalledExactlyOnceWith("cache_purge_failed", "ctx.cache yok");
  });

  it("D1 okunamazsa günlüğe yazar, temizlemez ve fırlatır", async () => {
    const [cache, failed] = [cacheWith(ok), error()];
    const db = makeTestD1("", undefined) as unknown as D1Database; // tablolar yok
    await expect(purgeWhenDue(now, db, cache)).rejects.toThrow("no such table");

    expect(failed).toHaveBeenCalledExactlyOnceWith("cache_purge_d1", expect.stringContaining("no such table"));
    expect(cache.purge).not.toHaveBeenCalled();
  });
});

describe("requestPurge: cron, Worker'ın kendi fetch'i üzerinden temizler", () => {
  const due = at("2027-01-11T00:00:00Z");
  const quietTime = at("2027-01-20T12:00:00Z");
  const seed = `INSERT INTO source_files (year, month, revision, file_name, row_count, imported_at)
                VALUES (2026, 12, 1, 'x', 1, '2026-12-05 05:24:49'); INSERT INTO fx_index VALUES (202612, 43);`;

  /** Gerçek handler ve onu çağıran binding; `answers` handler'ın binding'e verdiği yanıtlardır. */
  function setup({ purge = ok as CacheContext["purge"], db = testDb(seed) as D1Database } = {}) {
    const cache = cacheWith(purge);
    const [next, blood] = [vi.fn<Fetcher>(async () => new Response("next")), vi.fn<Fetcher>(async () => new Response("blood"))];
    const handle = createHandler({ next, blood });
    const env = { DB: db, BLOOD_ROUTES: "leaf,brand,calculate" } as unknown as Env;
    const send = async (req: Request) => (await handle(req, env, { cache } as unknown as ExecutionContext))!;
    const requests: Request[] = [];
    const answers: Response[] = [];
    const self = {
      fetch: async (url: string, init?: RequestInit) => {
        const req = new Request(url, init);
        requests.push(req.clone() as Request);
        const res = await send(req);
        answers.push(res.clone());
        return res;
      },
    };
    return { cache, next, blood, send, self, requests, answers };
  }
  const spies = () => ({
    logged: vi.spyOn(console, "log").mockImplementation(() => {}),
    failed: vi.spyOn(console, "error").mockImplementation(() => {}),
  });

  it("temizler, nedeni günlüğe yazar, Blood'a ve Next'e uğramaz, saklanmaz", async () => {
    const [{ logged, failed }, worker] = [spies(), setup()];
    await requestPurge(due, worker.self);

    expect(worker.cache.purge).toHaveBeenCalledExactlyOnceWith({ purgeEverything: true });
    expect(logged).toHaveBeenCalledExactlyOnceWith("cache_purged", "badge");
    expect(failed).not.toHaveBeenCalled();
    expect(worker.blood).not.toHaveBeenCalled();
    expect(worker.next).not.toHaveBeenCalled();
    expect(worker.answers).toHaveLength(1);
    expect(worker.answers[0].headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(worker.answers[0].headers.get("Cache-Control")).toBe("no-store");
  });

  it("neden yoksa başarıyla biter ve temizlemez", async () => {
    const [{ logged, failed }, worker] = [spies(), setup()];
    await requestPurge(quietTime, worker.self);

    expect(worker.answers).toHaveLength(1);
    expect(worker.cache.purge).not.toHaveBeenCalled();
    expect(logged).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });

  it.each([
    "https://tramerli.com", "https://tramerli-preview.example.workers.dev", "https://cache-purge.internal.tramerli.com",
    "https://tramerli.com.cache-purge.internal", "https://tramerli.com/https://cache-purge.internal",
  ])("ziyaretçi aynı istekle temizleyemez: %s", async (origin) => {
    const worker = setup();
    await requestPurge(due, worker.self);
    const sent = worker.requests[0];
    worker.cache.purge.mockClear();
    worker.next.mockClear();

    const url = new URL(sent.url);
    const res = await worker.send(new Request(`${origin}${url.pathname}${url.search}`, {
      method: "POST",
      body: await sent.text(),
      headers: { ...Object.fromEntries(sent.headers), "X-Forwarded-Host": url.host, "X-Original-URL": sent.url },
    }));

    expect(await res.text()).toBe("next"); // bugünkü gibi
    expect(worker.next).toHaveBeenCalledOnce();
    expect(worker.cache.purge).not.toHaveBeenCalled();
  });

  it.each([
    ["GET", undefined, 405],
    ["POST", "", 400],
    ["POST", "{", 400],
    ["POST", "null", 400],
    ["POST", "{}", 400],
    ["POST", `{"scheduledTime":"${due}"}`, 400],
  ])("iç adrese bozuk istek temizlemez, sayfalara da düşmez: %s %s -> %i", async (method, body, status) => {
    const worker = setup();
    const res = await worker.send(new Request("https://cache-purge.internal/", { method, body }));

    expect(res.status).toBe(status);
    expect(res.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(worker.cache.purge).not.toHaveBeenCalled();
    expect(worker.blood).not.toHaveBeenCalled();
    expect(worker.next).not.toHaveBeenCalled();
  });

  it.each([
    ["başarısız temizleme", { purge: async () => ({ success: false, errors: [{ code: 1, message: "rate limited" }] }) }, "rate limited"],
    ["okunamayan D1", { db: makeTestD1("", undefined) as unknown as D1Database }, "no such table"],
  ])("fetch'teki hata cron'u da başarısız kılar: %s", async (_ad, options, message) => {
    const [{ logged, failed }, worker] = [spies(), setup(options)];
    await expect(requestPurge(due, worker.self)).rejects.toThrow(message);

    expect(worker.answers[0].status).toBe(500);
    expect(worker.answers[0].headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(failed).toHaveBeenLastCalledWith("cache_purge_failed", "scheduled", expect.stringContaining(message));
    expect(logged).not.toHaveBeenCalled();
  });

  const answering = (body: string | null, status = 200) => ({ fetch: async () => new Response(body, { status }) });
  it.each([
    ["binding yok", undefined, "WORKER_SELF_REFERENCE"],
    ["binding fırlatır", { fetch: async () => { throw new Error("bağlanamadı"); } }, "bağlanamadı"],
    ["200 değil", answering('{"purged":"badge"}', 503), "503"],
    ["204", answering(null, 204), "204"],
    ["sayfa HTML'i", answering("<!DOCTYPE html>"), "yanıt"],
    ["boş gövde", answering(""), "yanıt"],
    ["null", answering("null"), "yanıt"],
    ["alanı eksik JSON", answering("{}"), "yanıt"],
    ["alanı yanlış türde JSON", answering('{"purged":true}'), "yanıt"],
  ])("beklenmeyen yanıt sessizce geçmez: %s", async (_ad, self, message) => {
    const { logged, failed } = spies();
    await expect(requestPurge(due, self)).rejects.toThrow(message);

    expect(failed).toHaveBeenCalledExactlyOnceWith("cache_purge_failed", "scheduled", expect.stringContaining(message));
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("yarım içe aktarma sırasında saklanan sayfa", () => {
  const PAGE = "https://tramerli.com/hesapla/2020/bmw";
  const insertPrice = (period: number, model: number, price: number) =>
    `INSERT INTO insurance_prices VALUES (1, ${model}, 2020, ${period}, '2026-11-01', '2026-12-01', ${price});`;
  const insertFile = (month: number, importedAt: string) =>
    `INSERT INTO source_files (year, month, revision, file_name, row_count, imported_at)
     VALUES (2026, ${month}, 1, 'x', 2, '${importedAt}')
     ON CONFLICT (year, month) DO UPDATE SET imported_at = excluded.imported_at;`;
  const clearMonth = (period: number) =>
    `DELETE FROM insurance_prices WHERE period = ${period};
     DELETE FROM source_files WHERE year * 100 + month = ${period};`;

  let db: TestDb;
  let edge: Map<string, string>;
  /** Kenardan okur; yoksa handler'dan geçirir ve politika izin verirse saklar. */
  let visit: () => Promise<string>;
  let cron: (iso: string) => Promise<void>;

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    db = testDb(`${insertPrice(202611, 1, 100)} ${insertPrice(202611, 2, 200)} ${insertFile(11, "2026-11-04 05:24:49")}
                 INSERT INTO fx_index VALUES (202611, 42), (202612, 43);`);
    edge = new Map();

    // Blood sayfaları gibi: marka sayfası son tamamlanmış ayı, araç fiyatı ise en yeni satırı okur.
    const blood: Fetcher = async (_req, env) => {
      const period = await latestPricePeriod(env.DB as never);
      const { results } = await env.DB
        .prepare("SELECT price FROM insurance_prices WHERE period = ? ORDER BY model_code").bind(period).all<{ price: number }>();
      const newest = await env.DB
        .prepare("SELECT price FROM insurance_prices WHERE model_code = 1 ORDER BY period DESC LIMIT 1").first<{ price: number }>();
      return new Response(`${results.map((row) => row.price).join("+")} araç:${newest?.price}`);
    };
    const handle = createHandler({ blood, next: async () => null });
    const env = { DB: db, BLOOD_ROUTES: "brand" } as unknown as Env;

    visit = async () => {
      const hit = edge.get(PAGE);
      if (hit !== undefined) return hit;
      const res = (await handle(new Request(PAGE), env, {} as ExecutionContext))!;
      const body = await res.text();
      if (res.headers.get("Cloudflare-CDN-Cache-Control") === "max-age=2592000, stale-if-error=0") edge.set(PAGE, body);
      return body;
    };
    const cache = { purge: async () => (edge.clear(), { success: true, errors: [] }) };
    const self = { fetch: async (url: string, init?: RequestInit) => (await handle(new Request(url, init), env, { cache } as unknown as ExecutionContext))! };
    cron = (iso) => requestPurge(at(iso), self);
  });

  it("yeni ay: source_files satırından sonraki temizleme onu siler", async () => {
    db._sqlite.exec(insertPrice(202612, 1, 110));
    expect(await visit()).toBe("100+200 araç:110");

    await cron("2026-12-05T05:00:00Z"); // içe aktarma sürüyor: temizlenecek bir olay yok
    expect(await visit()).toBe("100+200 araç:110");

    db._sqlite.exec(insertPrice(202612, 2, 220) + insertFile(12, "2026-12-05 05:24:49"));
    expect(await visit()).toBe("100+200 araç:110"); // cron'a kadar eski kopya
    await cron("2026-12-05T06:00:00Z");
    expect(await visit()).toBe("110+220 araç:110");
  });

  it("aynı ayın yeniden içe aktarılması: yarım kopya da, eski kopya da kalmaz", async () => {
    db._sqlite.exec(insertPrice(202612, 1, 110) + insertPrice(202612, 2, 220) + insertFile(12, "2026-12-05 05:24:49"));
    expect(await visit()).toBe("110+220 araç:110");

    // Silme bir olay değildir; bu arada saklanan sayfa önceki aya düşer.
    db._sqlite.exec(clearMonth(202612));
    edge.clear();
    expect(await visit()).toBe("100+200 araç:100");
    await cron("2026-12-20T05:00:00Z");
    expect(await visit()).toBe("100+200 araç:100");

    db._sqlite.exec(insertPrice(202612, 1, 111) + insertPrice(202612, 2, 222) + insertFile(12, "2026-12-20 05:24:49"));
    await cron("2026-12-20T06:00:00Z");
    expect(await visit()).toBe("111+222 araç:111");
  });

  it("temizlemeden önce okunup sonra saklanan kopyayı bir sonraki çalışma siler", async () => {
    db._sqlite.exec(insertPrice(202612, 1, 110) + insertPrice(202612, 2, 220) + insertFile(12, "2026-12-05 05:24:49"));
    await cron("2026-12-05T06:00:00Z");
    edge.set(PAGE, "yarım kopya"); // temizlemeden önce başlayıp sonra biten istek
    await cron("2026-12-05T07:00:00Z");

    expect(await visit()).toBe("110+220 araç:110");
  });

  it("kur fiyatlardan bir gün sonra gelirse kursuz kopya 06:00'da silinir", async () => {
    const rate = "SELECT usd FROM fx_index WHERE period = 202701";
    const page = async () => {
      if (!edge.has(PAGE)) edge.set(PAGE, `kur:${(await db.prepare(rate).first<{ usd: number }>())?.usd}`);
      return edge.get(PAGE);
    };
    db._sqlite.exec(`INSERT INTO source_files (year, month, revision, file_name, row_count, imported_at)
                     VALUES (2027, 1, 1, 'x', 2, '2027-01-04 05:24:49');`);
    await cron("2027-01-05T05:00:00Z"); // kur geride: her saat temizlenir
    expect(await page()).toBe("kur:undefined");

    db._sqlite.exec("INSERT INTO fx_index VALUES (202701, 44);"); // 05:26
    expect(await page()).toBe("kur:undefined");
    await cron("2027-01-05T06:00:00Z");
    expect(await page()).toBe("kur:44");
  });

  it("içe aktarmadan sonraki üç çalışma da kaçarsa ertesi gün 06:00 temizler", async () => {
    expect(await visit()).toBe("100+200 araç:100");
    db._sqlite.exec(insertPrice(202612, 1, 110) + insertPrice(202612, 2, 220) + insertFile(12, "2026-12-05 05:24:49"));

    await cron("2026-12-05T09:00:00Z"); // 06:00, 07:00 ve 08:00 çalışmadı
    expect(await visit()).toBe("100+200 araç:100");
    await cron("2026-12-06T06:00:00Z");
    expect(await visit()).toBe("110+220 araç:110");
  });
});
