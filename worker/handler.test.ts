// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createHandler, type Fetcher } from "./handler";

const env = {} as Env;
const ctx = {} as ExecutionContext;

const get = (path: string, init?: RequestInit) => new Request(new URL(path, "https://tramerli.com"), init);
const cdn = (res: Response | null) => res?.headers.get("Cloudflare-CDN-Cache-Control");
const stored = (seconds: number) => `max-age=${seconds}, stale-if-error=0`;

/** Her çağrıda aynı içerikle yeni yanıt dönen Next taklidi. */
const nextWith = (init?: ResponseInit) => vi.fn<Fetcher>(async () => new Response("next", init));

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
    const res = await createHandler({ next: nextWith(), blood })(get("/hesapla/2020/bmw/520i"), env, ctx);

    expect(blood).toHaveBeenCalledOnce();
    expect(await res?.text()).toBe("next");
    expect(cdn(res)).toBe(stored(10800));
  });

  it("blood yanıt verirse Next çağrılmaz", async () => {
    const next = nextWith();
    const blood: Fetcher = async () => new Response("blood");
    const res = await createHandler({ next, blood })(get("/hesapla/2020/bmw/520i"), env, ctx);

    expect(next).not.toHaveBeenCalled();
    expect(await res?.text()).toBe("blood");
    expect(cdn(res)).toBe(stored(21600));
    expect(res?.headers.has("Vary")).toBe(false);
  });

  it("POST gövdesi blood'dan sonra Next'te hâlâ okunur", async () => {
    const seen: string[] = [];
    const blood: Fetcher = async (req) => {
      seen.push(await req.text());
      return null;
    };
    const next: Fetcher = async (req) => new Response(await req.text());
    const req = get("/api/calculate", { method: "POST", body: '{"year":2020}' });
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

  it("koşullu isteğin 304 yanıtı bozulmadan geçer", async () => {
    const next = nextWith();
    next.mockResolvedValue(new Response(null, { status: 304, headers: { ETag: '"v1"' } }));
    const req = get("/", { headers: { "If-None-Match": '"v1"' } });
    const res = await createHandler({ next, blood: null })(req, env, ctx);

    expect(next.mock.calls[0][0].headers.get("If-None-Match")).toBe('"v1"');
    expect(res?.status).toBe(304);
    expect(res?.body).toBeNull();
    expect(res?.headers.get("ETag")).toBe('"v1"');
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
