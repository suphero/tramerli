// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeTestD1 } from "../test-support/d1-sqlite.mjs";
import { createBlood, type BloodInput } from "./blood";

const compiled = {} as WebAssembly.Module;
const input: Omit<BloodInput, "results"> = {
  method: "GET",
  path: "/hesapla/2020/citroën/c3",
  query: [["t", "gizli"]],
  body: "gizli gövde",
  now_ms: 1766745600123,
  assets: { css: ["/a.css"], js: ["/a.js"], ga_id: "G-1" },
};

const pass = () => reply({ kind: "pass" });
const query = (...statements: { sql: string; params: (string | number)[] }[]) => reply({ kind: "query", statements });
const page = (body: string, status = 200, headers: [string, string][] = []) =>
  reply({ kind: "response", status, headers }, body);

function reply(header: object, body = ""): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(header));
  const raw = new TextEncoder().encode(body);
  const out = new Uint8Array(4 + json.length + raw.length);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  out.set(raw, 4 + json.length);
  return out;
}

/** `handle` yerine verilen işlevi çalıştıran, bellek kurallarını denetleyen WASM taklidi. */
function fakeWasm(handle: (input: BloodInput) => Uint8Array) {
  const memory = new WebAssembly.Memory({ initial: 1 });
  const live = new Map<number, number>();
  let top = 16;
  const exports = {
    memory,
    __wasm_call_ctors: vi.fn(),
    blood_alloc: vi.fn((size: number) => {
      const at = top;
      top += Math.ceil(size / 16) * 16;
      // Büyüyen bellek eski görünümleri geçersiz kılar.
      const missing = top - memory.buffer.byteLength;
      if (missing > 0) memory.grow(Math.ceil(missing / 65536));
      live.set(at, size);
      return at;
    }),
    blood_free: vi.fn((ptr: number, size: number) => {
      expect(live.get(ptr)).toBe(size);
      live.delete(ptr);
    }),
    handle: vi.fn((ptr: number, len: number, out: number, capacity: number) => {
      const text = new TextDecoder().decode(new Uint8Array(memory.buffer, ptr, len));
      const bytes = handle(JSON.parse(text) as BloodInput);
      if (bytes.length <= capacity) new Uint8Array(memory.buffer).set(bytes, out);
      return bytes.length;
    }),
  };
  return { exports, live, memory };
}

const instantiateWith = (...wasms: ReturnType<typeof fakeWasm>[]) => {
  const queue = [...wasms];
  return vi.fn(() => ({ exports: queue.shift()?.exports }) as unknown as WebAssembly.Instance);
};

const db = makeTestD1("CREATE TABLE brands (code INTEGER, name TEXT); INSERT INTO brands VALUES (1, 'Citroën'), (2, 'BMW');") as unknown as D1Database;

let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("createBlood", () => {
  it("sorguları db.batch ile çalıştırıp sonuçları sırayla geri verir", async () => {
    const batch = vi.spyOn(db, "batch");
    const seen: BloodInput[] = [];
    const wasm = fakeWasm((given) => {
      seen.push(given);
      return given.results.length === 0
        ? query(
            { sql: "SELECT name FROM brands WHERE code = ?", params: [2] },
            { sql: "SELECT code FROM brands WHERE name = ?", params: ["Citroën"] },
            { sql: "SELECT code FROM brands WHERE code > 9", params: [] },
          )
        : page("<h1>Citroën</h1>", 404, [["Content-Type", "text/html; charset=utf-8"], ["Link", "a"], ["Link", "b"]]);
    });

    const res = await createBlood(compiled, instantiateWith(wasm)).run(input, db);

    expect(batch).toHaveBeenCalledOnce();
    expect(seen).toEqual([
      { ...input, results: [] },
      { ...input, results: [[{ name: "BMW" }], [{ code: 1 }], []] },
    ]);
    expect(res?.status).toBe(404);
    expect(res?.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(res?.headers.get("Link")).toBe("a, b");
    expect(await res?.text()).toBe("<h1>Citroën</h1>");
  });

  it("ikinci turda ilk turun sonuçlarını da korur", async () => {
    const wasm = fakeWasm(({ results }) => {
      if (results.length < 2) return query({ sql: "SELECT ? AS n", params: [results.length] });
      return page(JSON.stringify(results));
    });
    const res = await createBlood(compiled, instantiateWith(wasm)).run(input, db);
    expect(await res?.json()).toEqual([[{ n: 0 }], [{ n: 1 }]]);
  });

  it("çıktı arabelleği yetmezse büyütüp aynı girdiyle yeniden çağırır", async () => {
    const body = "ş".repeat(1_000_000);
    const wasm = fakeWasm(() => page(body));
    const blood = createBlood(compiled, instantiateWith(wasm));

    expect(await (await blood.run(input, db))?.text()).toBe(body);
    const [first, second] = wasm.exports.handle.mock.calls;
    expect(second.slice(0, 2)).toEqual(first.slice(0, 2));

    // Büyüyen arabellek sonraki isteklerde kullanılır.
    await blood.run(input, db);
    expect(wasm.exports.handle).toHaveBeenCalledTimes(3);
  });

  it("yanıt gövdesi sonraki çağrıdan etkilenmez", async () => {
    let body = "birinci";
    const blood = createBlood(compiled, instantiateWith(fakeWasm(() => page(body))));
    const first = await blood.run(input, db);
    body = "ikinci!";
    await blood.run(input, db);
    expect(await first?.text()).toBe("birinci");
  });

  it("gövdesiz durum kodlarında da yanıt kurar", async () => {
    const res = await createBlood(compiled, instantiateWith(fakeWasm(() => page("", 304)))).run(input, db);
    expect(res?.status).toBe(304);
    expect(res?.body).toBeNull();
  });

  it("pass için null döner; örnek bir kez kurulur ve girdi belleği geri verilir", async () => {
    const wasm = fakeWasm(pass);
    const instantiate = instantiateWith(wasm);
    const blood = createBlood(compiled, instantiate);

    expect(await blood.run(input, db)).toBeNull();
    const afterFirst = wasm.live.size;
    expect(await blood.run(input, db)).toBeNull();

    expect(instantiate).toHaveBeenCalledExactlyOnceWith(compiled);
    expect(wasm.exports.__wasm_call_ctors).toHaveBeenCalledOnce();
    expect(wasm.live.size).toBe(afterFirst);
    expect(afterFirst).toBe(1); // yalnızca çıktı arabelleği
    expect(error).not.toHaveBeenCalled();
  });

  it("trap'te null döner, blood_trap loglar ve sonraki istekte yeni örnek kurar", async () => {
    const broken = fakeWasm(() => {
      throw new WebAssembly.RuntimeError("unreachable");
    });
    const instantiate = instantiateWith(broken, fakeWasm(() => page("ok")));
    const blood = createBlood(compiled, instantiate);

    expect(await blood.run(input, db)).toBeNull();
    expect(error).toHaveBeenCalledExactlyOnceWith("blood_trap", input.path, "unreachable");
    expect(await (await blood.run(input, db))?.text()).toBe("ok");
    expect(instantiate).toHaveBeenCalledTimes(2);
    expect(broken.exports.handle).toHaveBeenCalledOnce();
  });

  it.each([
    ["blood_alloc 0 dönerse", () => {
      const wasm = fakeWasm(pass);
      wasm.exports.blood_alloc.mockReturnValue(0);
      return wasm;
    }],
    ["handle 0 dönerse", () => fakeWasm(() => new Uint8Array())],
    ["yanıt geçersizse", () => fakeWasm(() => page("x", 200, [["Location", "/gizli\n"], ["b ad", "gizli"]]))],
  ])("%s trap gibi davranır", async (_ad, wasm) => {
    const instantiate = instantiateWith(wasm(), fakeWasm(() => page("ok")));
    const blood = createBlood(compiled, instantiate);

    expect(await blood.run(input, db)).toBeNull();
    expect(error).toHaveBeenCalledExactlyOnceWith("blood_trap", input.path, expect.not.stringContaining("gizli"));
    expect(await (await blood.run(input, db))?.text()).toBe("ok");
  });

  it("sorgu beklerken başka istek trap ederse yeni örnekle devam eder", async () => {
    const first = fakeWasm(({ path, results }) => {
      if (path === "/trap") throw new WebAssembly.RuntimeError("unreachable");
      return results.length ? page("eski") : query({ sql: "SELECT 1", params: [] });
    });
    const second = fakeWasm(({ results }) => page(`yeni ${results.length}`));
    const blood = createBlood(compiled, instantiateWith(first, second));

    const waiting = blood.run(input, db);
    expect(await blood.run({ ...input, path: "/trap" }, db)).toBeNull();
    expect(await (await waiting)?.text()).toBe("yeni 1");
  });

  it.each([
    ["batch reddederse", "SELECT x FROM brands", db, "no such column: x"],
    ["prepare fırlatırsa", "SELECT 1", { prepare() { throw new TypeError("D1_ERROR"); } } as unknown as D1Database, "D1_ERROR"],
    ["DB binding'i yoksa", "SELECT 1", undefined as unknown as D1Database, "DB binding'i yok"],
  ])("D1 hatasında 503 ve no-store döner, nedeni loglar: %s", async (_ad, sql, failing, reason) => {
    const wasm = fakeWasm(() => query({ sql, params: [] }));
    const res = await createBlood(compiled, instantiateWith(wasm)).run(input, failing);

    expect(res?.status).toBe(503);
    expect(res?.headers.get("Cache-Control")).toBe("no-store");
    expect(res?.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(await res?.text()).toMatch(/tekrar deneyin/);
    expect(error).toHaveBeenCalledExactlyOnceWith("blood_d1", input.path, reason);
    expect(wasm.exports.handle).toHaveBeenCalledOnce();
    expect(wasm.live.size).toBe(1);
  });

  it.each([
    // D1 istemcisinin tip hatası bağlanan değeri iletiye koyar.
    ["D1_TYPE_ERROR: Type 'object' not supported for value 'Şahin (S)'", "D1_TYPE_ERROR: Type 'object' not supported for value '[değer]'"],
    ["D1_ERROR: Şahin: no such column: price1", "D1_ERROR: [değer]: no such column: price1"],
    ["D1_ERROR: 1 near gizli, gizli gövde", "D1_ERROR: [değer] near [değer], [değer]"],
  ])("D1 hatasının nedeni istek verisi olmadan loglanır: %s", async (message, logged) => {
    const failing = {
      prepare: () => ({ bind: () => ({}) }),
      batch: async () => { throw new Error(message); },
    } as unknown as D1Database;
    const wasm = fakeWasm(() => query({ sql: "SELECT ?, ?", params: ["Şahin", 1] }, { sql: "SELECT ?, ?", params: ["Şahin (S)", ""] }));

    expect((await createBlood(compiled, instantiateWith(wasm)).run(input, failing))?.status).toBe(503);
    expect(error).toHaveBeenCalledExactlyOnceWith("blood_d1", input.path, logged);
  });

  it("çok büyük gövdede de D1 hatası 503 döner", async () => {
    const big = { ...input, body: "x".repeat(20_000_000) };
    const wasm = fakeWasm(() => query({ sql: "SELECT x FROM brands", params: [] }));

    expect((await createBlood(compiled, instantiateWith(wasm)).run(big, db))?.status).toBe(503);
    expect(error).toHaveBeenCalledExactlyOnceWith("blood_d1", input.path, "no such column: x");
  });

  it("6 turdan fazla sorgu isterse null döner ve blood_loop loglar", async () => {
    const batch = vi.spyOn(db, "batch");
    const wasm = fakeWasm(() => query({ sql: "SELECT 1", params: [] }));

    expect(await createBlood(compiled, instantiateWith(wasm)).run(input, db)).toBeNull();
    expect(batch).toHaveBeenCalledTimes(6);
    expect(error).toHaveBeenCalledExactlyOnceWith("blood_loop", input.path);
  });
});

// Kaynaktan eski bir derleme yanıltır: yerelde atlanır, CI'da (`check` önce derler) atlanmaz.
const wasmFile = "blood/dist/tramerli.wasm";
const builtAt = existsSync(wasmFile) ? statSync(wasmFile).mtimeMs : 0;
const isFresh = readdirSync("blood")
  .filter((name) => name.endsWith(".blood"))
  .every((name) => statSync(`blood/${name}`).mtimeMs <= builtAt);

describe.skipIf(!isFresh && !process.env.CI)("gerçek WASM (npm run build:blood)", () => {
  const load = () => {
    let instance: WebAssembly.Instance | undefined;
    const instantiate = vi.fn((module: WebAssembly.Module) => (instance = new WebAssembly.Instance(module, {})));
    const blood = createBlood(new WebAssembly.Module(readFileSync(wasmFile)), instantiate);
    const memoryBytes = () => (instance?.exports.memory as WebAssembly.Memory).buffer.byteLength;
    return { blood, instantiate, memoryBytes };
  };

  it("bilinmeyen yol için null döner", async () => {
    expect(await load().blood.run({ ...input, path: "/yok" }, db)).toBeNull();
    expect(error).not.toHaveBeenCalled();
  });

  it("çok sayıda çağrıda bellek büyümez", async () => {
    const { blood, instantiate, memoryBytes } = load();
    const run = (i: number) => blood.run({ ...input, body: "ğ".repeat((i % 50) * 1000) }, db);

    for (let i = 0; i < 50; i++) await run(i);
    const warm = memoryBytes();
    for (let i = 0; i < 2000; i++) await run(i);

    expect(memoryBytes()).toBe(warm);
    expect(instantiate).toHaveBeenCalledOnce();
    expect(error).not.toHaveBeenCalled();
  });
});
