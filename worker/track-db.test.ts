// @vitest-environment node
import { describe, expect, it } from "vitest";
import { trackDb } from "./track-db";

/** Gerçek binding gibi: özel alanlar yüzünden yanlış `this` ile çağrılırsa TypeError verir. */
class NativeStatement {
  #sql: string;
  #values: unknown[];
  constructor(sql: string, values: unknown[] = []) {
    this.#sql = sql;
    this.#values = values;
  }
  static isNative(value: object) {
    return #sql in value;
  }
  bind(...values: unknown[]) {
    if (values.includes(undefined)) throw new TypeError("D1_TYPE_ERROR");
    return new NativeStatement(this.#sql, values);
  }
  async #execute<T>(result: T) {
    if (this.#sql === "bad") throw new Error("D1_ERROR");
    return result;
  }
  all() { return this.#execute({ results: this.#values }); }
  run() { return this.#execute({ success: true }); }
  raw(options?: unknown) { return this.#execute([options]); }
  first(column?: string) { return this.#execute({ column }); }
}

class NativeDb {
  #bookmark = "b1";
  prepare(sql: string) {
    if (sql === "") throw new TypeError("empty");
    return new NativeStatement(sql);
  }
  async batch(statements: object[]) {
    if (!statements.every(NativeStatement.isNative)) throw new TypeError("Illegal invocation");
    return statements.map(() => this.#bookmark);
  }
  async exec(sql: string) {
    if (sql === "bad") throw new Error("D1_ERROR");
    return { count: 1, bookmark: this.#bookmark };
  }
  withSession() { return new NativeDb(); }
  getBookmark() { return this.#bookmark; }
}

function setup() {
  const native = new NativeDb();
  const env = { DB: native, NEXT_PUBLIC_GA_ID: "G-1" } as unknown as Env;
  const tracked = trackDb(env);
  return { native, env, tracked, db: tracked.env.DB };
}

describe("trackDb", () => {
  it("env'i değiştirmez; diğer binding'ler ve sarmalayıcı istek boyunca sabittir", () => {
    const { native, env, tracked } = setup();

    expect(env.DB).toBe(native);
    expect(tracked.env.DB).not.toBe(native);
    expect(tracked.env.DB).toBe(tracked.env.DB);
    expect(tracked.env.NEXT_PUBLIC_GA_ID).toBe("G-1");
  });

  it("DB'siz env olduğu gibi çalışır", () => {
    const env = { NEXT_PUBLIC_GA_ID: "G-1" } as Env;
    const tracked = trackDb(env);

    expect(tracked.env).toEqual(env);
    expect(tracked.failed()).toBe(false);
  });

  it("başarılı çağrıların sonucunu ve argümanlarını aynen iletir", async () => {
    const { tracked, db } = setup();
    const statement = db.prepare("ok").bind(1, "a");

    expect(await statement.all()).toEqual({ results: [1, "a"] });
    expect(await statement.first("col")).toEqual({ column: "col" });
    expect(await statement.first()).toEqual({ column: undefined });
    expect(await statement.run()).toEqual({ success: true });
    expect(await statement.raw({ columnNames: true })).toEqual([{ columnNames: true }]);
    expect(await db.exec("ok")).toEqual({ count: 1, bookmark: "b1" });
    expect(tracked.failed()).toBe(false);
  });

  it("batch yerel ifadeleri alır", async () => {
    const { tracked, db } = setup();

    expect(await db.batch([db.prepare("a"), db.prepare("b").bind(1)])).toEqual(["b1", "b1"]);
    expect(tracked.failed()).toBe(false);
  });

  it("withSession çalışır ve oturumdaki hatalar da izlenir", async () => {
    const { tracked, db } = setup();
    const session = db.withSession("first-primary");

    expect(session.getBookmark()).toBe("b1");
    expect(await session.batch([session.prepare("a")])).toEqual(["b1"]);
    expect(tracked.failed()).toBe(false);
    await expect(session.prepare("bad").all()).rejects.toThrow("D1_ERROR");
    expect(tracked.failed()).toBe(true);
  });

  it.each<[string, (db: D1Database) => Promise<unknown>]>([
    ["all", (db) => db.prepare("bad").all()],
    ["first", (db) => db.prepare("bad").bind(1).first()],
    ["run", (db) => db.prepare("bad").run()],
    ["raw", (db) => db.prepare("bad").raw()],
    ["exec", (db) => db.exec("bad")],
  ])("%s reddederse hata aynen yayılır ve işaretlenir", async (_ad, call) => {
    const { tracked, db } = setup();

    await expect(call(db)).rejects.toThrow("D1_ERROR");
    expect(tracked.failed()).toBe(true);
  });

  it.each<[string, (db: D1Database) => unknown]>([
    ["prepare", (db) => db.prepare("")],
    ["bind", (db) => db.prepare("ok").bind(undefined)],
  ])("%s eşzamanlı fırlatırsa hata aynen yayılır ve işaretlenir", (_ad, call) => {
    const { tracked, db } = setup();

    expect(() => call(db)).toThrow(TypeError);
    expect(tracked.failed()).toBe(true);
  });
});
