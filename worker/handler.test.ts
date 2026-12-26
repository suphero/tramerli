// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { bloodInput, createBlood } from "./blood";
import { createHandler, type Fetcher } from "./handler";

/** `routes`: Worker'ın BLOOD_ROUTES değişkeni; undefined = tanımsız. */
const envWith = (routes: string | undefined) => ({ BLOOD_ROUTES: routes }) as unknown as Env;
const env = envWith("leaf,calculate");
const ctx = {} as ExecutionContext;

const LEAF = "/hesapla/2020/bmw/520i";
const BRAND = "/hesapla/2020/bmw";
const CALCULATE = "/api/calculate";
const get = (path: string, init?: RequestInit) => new Request(new URL(path, "https://tramerli.com"), init);
const cdn = (res: Response | null) => res?.headers.get("Cloudflare-CDN-Cache-Control");
const stored = (seconds: number) => `max-age=${seconds}, stale-if-error=0`;

/** Her çağrıda aynı içerikle yeni yanıt dönen Next taklidi. */
const nextWith = (init?: ResponseInit) => vi.fn<Fetcher>(async () => new Response("next", init));

afterEach(() => vi.restoreAllMocks());

describe("createHandler", () => {
  it("Next yanıtına politikayı uygular", async () => {
    const next = nextWith();
    const req = get("/");
    const res = await createHandler({ next, blood: null })(req, env, ctx);

    expect(await res?.text()).toBe("next");
    expect(cdn(res)).toBe(stored(10800));
    expect(next).toHaveBeenCalledExactlyOnceWith(req, env, ctx);
  });

  it("blood null dönerse Next'e düşer", async () => {
    const blood = vi.fn<Fetcher>(async () => null);
    const res = await createHandler({ next: nextWith(), blood })(get(LEAF), env, ctx);

    expect(blood).toHaveBeenCalledOnce();
    expect(await res?.text()).toBe("next");
    expect(cdn(res)).toBe(stored(10800));
  });

  it("blood yanıt verirse Next çağrılmaz", async () => {
    const next = nextWith();
    const blood: Fetcher = async () => new Response("blood");
    const res = await createHandler({ next, blood })(get(LEAF), env, ctx);

    expect(next).not.toHaveBeenCalled();
    expect(await res?.text()).toBe("blood");
    expect(cdn(res)).toBe(stored(2592000));
    expect(res?.headers.has("Vary")).toBe(false);
  });

  it("POST gövdesi blood'dan sonra Next'te hâlâ okunur", async () => {
    const seen: string[] = [];
    const blood: Fetcher = async (req) => {
      seen.push(await req.text());
      return null;
    };
    const next: Fetcher = async (req) => new Response(await req.text());
    const req = get(CALCULATE, { method: "POST", body: '{"year":2020}' });
    const res = await createHandler({ next, blood })(req, env, ctx);

    expect(seen).toEqual(['{"year":2020}']);
    expect(await res?.text()).toBe('{"year":2020}');
    expect(cdn(res)).toBe("no-store");
  });

  it.each([
    ["RSC isteği", { headers: { RSC: "1" } }, undefined],
    ["Authorization taşıyan istek", { headers: { Authorization: "Bearer x" } }, undefined],
    ["Set-Cookie taşıyan yanıt", undefined, { headers: { "Set-Cookie": "a=1" } }],
  ])("%s saklanmaz", async (_ad, reqInit, resInit) => {
    const res = await createHandler({ next: nextWith(resInit), blood: null })(get("/", reqInit), env, ctx);

    expect(cdn(res)).toBe("no-store");
  });

  it("Blood route'una gelen RSC isteği HTML alır ve saklanmaz", async () => {
    const next = nextWith();
    const blood: Fetcher = async () => new Response("<!DOCTYPE html>", { headers: { "Content-Type": "text/html; charset=utf-8" } });
    const res = await createHandler({ next, blood })(get(`${LEAF}?_rsc=1a2b`, { headers: { RSC: "1" } }), env, ctx);

    expect(next).not.toHaveBeenCalled();
    expect(res?.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(res?.headers.get("Cache-Control")).toBe("no-store");
    expect(cdn(res)).toBe("no-store");
  });

  it.each([
    [undefined, "RSC"],
    ["Accept-Encoding", "Accept-Encoding, RSC"],
    ["rsc, next-router-state-tree", "rsc, next-router-state-tree"],
    // yalnızca adı RSC içeren başka bir başlık yeterli değil
    ["x-rsc-build", "x-rsc-build, RSC"],
  ])("saklanan Next yanıtı RSC'ye göre ayrılır: Vary %s -> %s", async (vary, expected) => {
    const next = nextWith(vary ? { headers: { Vary: vary } } : undefined);
    const res = await createHandler({ next, blood: null })(get("/"), env, ctx);

    expect(res?.headers.get("Vary")).toBe(expected);
  });

  it("koşullu isteğin 304 yanıtı bozulmadan, 200'ün politikasıyla geçer", async () => {
    const next = nextWith();
    next.mockResolvedValue(new Response(null, { status: 304, headers: { ETag: '"v1"' } }));
    const req = get("/", { headers: { "If-None-Match": '"v1"' } });
    const res = await createHandler({ next, blood: null })(req, env, ctx);

    expect(next.mock.calls[0][0].headers.get("If-None-Match")).toBe('"v1"');
    expect(res?.status).toBe(304);
    expect(res?.body).toBeNull();
    expect(res?.headers.get("ETag")).toBe('"v1"');
    expect(cdn(res)).toBe(stored(10800));
    expect(res?.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
    expect(res?.headers.get("Vary")).toBe("RSC");
  });

  it("RSC isteğine dönen 304 saklanmaz", async () => {
    const next: Fetcher = async () => new Response(null, { status: 304 });
    const req = get("/", { headers: { RSC: "1", "If-None-Match": '"v1"' } });
    const res = await createHandler({ next, blood: null })(req, env, ctx);

    expect(res?.status).toBe(304);
    expect(cdn(res)).toBe("no-store");
  });

  it("HEAD yanıtı gövdesiz geçer", async () => {
    const next: Fetcher = async () => new Response(null, { headers: { "Content-Length": "42" } });
    const res = await createHandler({ next, blood: null })(get("/", { method: "HEAD" }), env, ctx);

    expect(res?.body).toBeNull();
    expect(res?.headers.get("Content-Length")).toBe("42");
    expect(cdn(res)).toBe(stored(10800));
  });

  it("akan gövdeyi tamamlanmasını beklemeden iletir", async () => {
    let stream!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (controller) => void (stream = controller) });
    const next: Fetcher = async () => new Response(body);
    // Gövde henüz kapanmadı: tamponlansaydı bu satır hiç dönmezdi.
    const res = await createHandler({ next, blood: null })(get("/"), env, ctx);

    stream.enqueue(new TextEncoder().encode("ilk"));
    const reader = res!.body!.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("ilk");
    stream.close();
    expect((await reader.read()).done).toBe(true);
  });
});

describe("createHandler, BLOOD_ROUTES", () => {
  const post = () => get(CALCULATE, { method: "POST", body: "{}" });
  const answeredBy = async (req: Request, routes: string | undefined) => {
    const blood: Fetcher = async () => new Response("blood");
    return (await createHandler({ next: nextWith(), blood })(req, envWith(routes), ctx))?.text();
  };

  it.each([
    // [BLOOD_ROUTES, araç sayfası, marka sayfası, hesaplama API'si]
    ["", "next", "next", "next"],
    [undefined, "next", "next", "next"],
    ["leaf", "blood", "next", "next"],
    ["brand", "next", "blood", "next"],
    ["calculate", "next", "next", "blood"],
    ["leaf,calculate", "blood", "next", "blood"],
    ["leaf,calculate,brand", "blood", "blood", "blood"],
    ["  leaf ,\tcalculate ", "blood", "next", "blood"],
    ["hub, leaf,,toString", "blood", "next", "next"],
    ["Leaf", "next", "next", "next"],
  ])("%j: araç sayfası %s, marka sayfası %s, hesaplama %s", async (routes, leaf, brand, calculate) => {
    expect(await answeredBy(get(LEAF), routes)).toBe(leaf);
    expect(await answeredBy(get(LEAF, { method: "HEAD" }), routes)).toBe(leaf);
    expect(await answeredBy(get(`${BRAND}?sayfa=2`), routes)).toBe(brand);
    expect(await answeredBy(get(BRAND, { method: "HEAD" }), routes)).toBe(brand);
    expect(await answeredBy(post(), routes)).toBe(calculate);
  });

  it.each([
    ["GET", "/"],
    ["GET", "/hesapla/2020"],
    ["POST", BRAND],
    ["GET", "/hesapla/2020/bmw/520i/x"],
    ["GET", "/hesapla/sitemap/2020.xml"],
    ["POST", LEAF],
    ["GET", CALCULATE],
    ["GET", "/api/years"],
  ])("bütün route'lar açıkken de %s %s Blood'a sorulmaz", async (method, path) => {
    expect(await answeredBy(get(path, { method }), "leaf,calculate,brand")).toBe("next");
  });

  it("her istekte yeniden okunur", async () => {
    const handler = createHandler({ next: nextWith(), blood: async () => new Response("blood") });

    expect(await (await handler(get(LEAF), envWith("leaf"), ctx))?.text()).toBe("blood");
    expect(await (await handler(get(LEAF), envWith(""), ctx))?.text()).toBe("next");
  });

  it("kapalı route'ta istek kopyalanmaz", async () => {
    const req = get(LEAF);
    const clone = vi.spyOn(req, "clone");
    await createHandler({ next: nextWith(), blood: async () => null })(req, envWith("calculate"), ctx);

    expect(clone).not.toHaveBeenCalled();
  });
});

describe("createHandler, Blood hatası", () => {
  /** worker/index.ts'teki bağlantı, örneği kurulamayan bir modülle. */
  const broken = createBlood({} as WebAssembly.Module, () => {
    throw new Error("örnek kurulamadı");
  });
  const assets = { css: [], js: [], ga_id: "" };
  const trapping: Fetcher = async (req, { DB }) => broken.run(await bloodInput(req, assets, 0), DB);

  it("trap eden araç sayfası Next'ten 200 döner", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await createHandler({ next: nextWith(), blood: trapping })(get(`${LEAF}?t=gizli`), env, ctx);

    expect(res?.status).toBe(200);
    expect(await res?.text()).toBe("next");
    expect(error).toHaveBeenCalledExactlyOnceWith("blood_trap", LEAF, "örnek kurulamadı");
  });

  it.each([
    ["reddederse", async () => Promise.reject(new TypeError("gizli gövde"))],
    ["gövdeyi okuyup reddederse", async (req: Request) => Promise.reject(new TypeError(await req.text()))],
    ["eşzamanlı fırlatırsa", () => { throw new TypeError("gizli"); }],
  ] as [string, Fetcher][])("%s Next okunmamış gövdeyle yanıtlar; istek verisi loglanmaz", async (_ad, blood) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const next: Fetcher = async (req) => new Response(await req.text());
    const req = get(`${CALCULATE}?x=gizli`, { method: "POST", body: "gizli gövde" });
    const res = await createHandler({ next, blood })(req, env, ctx);

    expect(await res?.text()).toBe("gizli gövde");
    expect(error).toHaveBeenCalledExactlyOnceWith("blood_failed", CALCULATE, "TypeError");
  });
});

describe("createHandler, D1 hatası", () => {
  const statement = (sql: string) => ({
    all: async () => {
      if (sql === "bad") throw new Error("D1_ERROR");
      return { results: [] };
    },
  });
  const dbEnv = { ...env, DB: { prepare: statement } } as unknown as Env;

  /** Sayfaların yaptığı gibi hatayı yutar ve eksik veriyle yanıt döner. */
  const page = (sqlFor: (path: string) => string, status = 200): Fetcher => async (req, { DB }) => {
    await DB.prepare(sqlFor(new URL(req.url).pathname)).all().catch(() => null);
    return new Response(status === 304 ? null : "sayfa", { status });
  };

  it.each([200, 304, 404])("sayfa hatayı yutup %i dönse de saklanmaz", async (status) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await createHandler({ next: page(() => "bad", status), blood: null })(get("/bul"), dbEnv, ctx);

    expect(res?.status).toBe(status);
    expect(cdn(res)).toBe("no-store");
    expect(warn).toHaveBeenCalledExactlyOnceWith("d1_failed", "/bul");
  });

  it("hata yoksa saklanır", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await createHandler({ next: page(() => "ok"), blood: null })(get("/bul"), dbEnv, ctx);

    expect(cdn(res)).toBe(stored(10800));
    expect(warn).not.toHaveBeenCalled();
  });

  it("bir isteğin hatası paralel isteği etkilemez", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const handler = createHandler({ next: page((path) => (path === "/bul" ? "bad" : "ok")), blood: null });
    const [bad, ok] = await Promise.all([handler(get("/bul"), dbEnv, ctx), handler(get("/"), dbEnv, ctx)]);

    expect(cdn(bad)).toBe("no-store");
    expect(cdn(ok)).toBe(stored(10800));
  });

  it("blood ve Next aynı izlenen DB'yi görür", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const seen: unknown[] = [];
    const blood: Fetcher = async (_req, { DB }) => {
      seen.push(DB);
      await DB.prepare("bad").all().catch(() => null);
      return null;
    };
    const next: Fetcher = async (_req, { DB }) => {
      seen.push(DB);
      return new Response("next");
    };
    const res = await createHandler({ next, blood })(get(LEAF), dbEnv, ctx);

    expect(seen[0]).toBe(seen[1]);
    expect(cdn(res)).toBe("no-store");
  });
});
