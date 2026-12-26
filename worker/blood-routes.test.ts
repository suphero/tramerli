// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadBlood, skipRealWasm } from "../test-support/blood-wasm";
import { makeCatalogD1 } from "../test-support/catalog-d1";
import { bloodInput } from "./blood";
import { isBloodRoute } from "./blood-routes";

const assets = { css: [], js: [], ga_id: "" };
const paths = [
  "/", "/hesapla", "/hesapla/2020", "/hesapla/2020/bmw", "/hesapla/2020/bmw/520i-a", "/hesapla/2020/bmw/yok",
  "/hesapla/2020/yok/yok", "/hesapla/2020/yok", "/hesapla/0000/a", "/hesapla/2020/-", "/hesapla/2020/bmw/",
  "/hesapla/2020/citro%C3%ABn", "//hesapla/2020/bmw", "/hesapla/2020/bmw?sayfa=2", "/hesapla/2020/bmw?utm_source=x",
  "/hesapla/0000/a/0", "/hesapla/2020/-/-", "/hesapla/2020/bmw/520i-a/", "/hesapla/2020/bmw/520i-a/x",
  "/hesapla/2020/citro%C3%ABn/c3", "//hesapla/2020/bmw/520i-a", "/bul/x", "/api/calculate", "/api/calculate/",
  "/api/years",
];
const methods = ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"];
const requests = paths.flatMap((path) => methods.map((method) => [method, path] as const));

describe.skipIf(skipRealWasm)("isBloodRoute", () => {
  it("gerçek WASM'ın yanıtladığı her isteği kapsar", async () => {
    const { blood } = loadBlood();
    const db = makeCatalogD1() as unknown as D1Database;
    const answered: string[] = [];
    const missed: string[] = [];

    for (const [method, path] of requests) {
      const req = new Request(`https://tramerli.com${path}`, { method });
      if (!(await blood.run(await bloodInput(req, assets, Date.UTC(2026, 5, 15)), db))) continue;
      answered.push(`${method} ${path}`);
      if (!isBloodRoute(req, "leaf,calculate,brand")) missed.push(`${method} ${path}`);
    }

    expect(missed).toEqual([]);
    expect(answered).toEqual(expect.arrayContaining([
      "GET /hesapla/2020/bmw", "HEAD /hesapla/2020/yok", "GET /hesapla/2020/bmw/520i-a", "HEAD /hesapla/2020/bmw/yok", "POST /api/calculate",
    ]));
  });
});
