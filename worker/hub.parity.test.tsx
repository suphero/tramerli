// Marka sayfası: aynı adresi bugünkü Next sayfasına ve gerçek WASM'a verir. Bilinen tek fark grafiğin
// içidir: sunucu yalnızca yerini ayırır. Adanın yedek HTML'i, aynı props'la çizilen DepreciationChart ile
// karşılaştırılır.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadBlood, skipRealWasm } from "../test-support/blood-wasm";
import { addPrice, addVehicle, completeMonth, makeCatalogD1 } from "../test-support/catalog-d1";
import { securityHeaders } from "../test-support/security-headers";

const current = vi.hoisted(() => ({ d1: undefined as unknown }));
vi.mock("@/lib/d1", () => ({ getDb: () => current.d1 }));
vi.mock("next/font/google", () => ({ IBM_Plex_Sans: () => ({ variable: "font" }) }));
import * as hubPage from "@/app/hesapla/[year]/[brand]/page";
import { DepreciationChart } from "@/components/DepreciationChart";
import { mountIslands } from "@/islands/main";
import { slugify } from "@/lib/slug";
import * as parity from "../test-support/page-parity";

const { default: Page, generateMetadata } = hubPage;
const { addBrand, addModelYear, addNames, bloodContent, bloodHead, lines, nextHead, numbered, withoutChart } = parity;
type ChartProps = Parameters<typeof DepreciationChart>[0];

const HOSTILE_BRAND = `A&B "C" <b>`;
const HOSTILE_MODEL = `X'</script><script>alert(1)</script>&amp;`;
const june = { period: 202606, from: "2026-06-01", to: "2026-07-01" };
const july = { period: 202607, from: "2026-07-01", to: "2026-08-01" };

let d1: ReturnType<typeof makeCatalogD1>;
let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 5, 15) });
  current.d1 = d1 = makeCatalogD1();
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  expect(error).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

/** Haziran 2026 fiyatları: [model yılı, o yılın fiyatları]; `n`. fiyat `n`. modelindir. */
function addPrices(brand: number, name: string, years: [year: number, prices: number[]][]) {
  addNames(d1, brand, name, numbered(Math.max(...years.map(([, prices]) => prices.length))));
  for (const [year, prices] of years) {
    prices.forEach((price, i) => {
      addModelYear(d1, brand, i + 1, year);
      addPrice(d1, { brand, model: i + 1, year }, { ...june, price });
    });
  }
}

const runBlood = (path: string, loaded = loadBlood(), init?: RequestInit) => parity.runBlood(d1, loaded, path, init);

async function bloodPage(path: string, loaded = loadBlood()) {
  const res = (await runBlood(path, loaded))!;
  expect(res.status).toBe(200);
  const html = await res.text();
  return { html, doc: parity.parse(html) };
}

function pageArgs(path: string) {
  const [, , year, brand] = path.split("?")[0].split("/");
  return { params: Promise.resolve({ year, brand }), searchParams: parity.searchParamsOf(path) };
}

/** Bugünkü sayfa; çizilecek bir grafik varsa yerine boş kap konur ve props'u ayrıca döner. */
async function nextPage(path: string) {
  const args = pageArgs(path);
  let chart: ChartProps | undefined;
  const page = await parity.renderNext(path, await generateMetadata(args), await Page(args), (child) => {
    if (child.type !== DepreciationChart || !renderToStaticMarkup(child)) return null;
    chart = child.props as ChartProps;
    return <div data-island="depreciation-chart" />;
  });
  return { ...page, chart };
}

/** Sayfanın her yerinin Next ile eşit olduğunu doğrular; Blood sayfasını döner. */
async function same(path: string) {
  const [next, page] = [await nextPage(path), await bloodPage(path)];
  expect(bloodHead(page.doc)).toEqual(nextHead(next.metadata));

  const content = bloodContent(page.doc);
  const islands = content.querySelectorAll("[data-island]");
  expect(islands).toHaveLength(next.chart ? 1 : 0);
  if (next.chart) {
    const { island, props } = parity.readIsland<ChartProps>(page.doc, "depreciation-chart");
    expect(props).toEqual(next.chart);
    expect(lines(withoutChart(island.innerHTML))).toEqual(lines(withoutChart(renderToStaticMarkup(<DepreciationChart {...props} />))));
    islands[0].nextElementSibling!.remove();
    islands[0].replaceChildren();
  }
  expect(lines(content)).toEqual(lines(next.content));
  return { ...page, chart: next.chart };
}

const BMW = "/hesapla/2020/bmw";
const rows = (doc: Document) => [...doc.querySelectorAll('section[aria-label="Modeller"] li')].map((li) => li.textContent);

it("Next'e Blood'un yazmadığı bir viewport verilmez", () => {
  for (const segment of [...parity.layouts, hubPage]) {
    expect(Object.keys(segment)).not.toContain("viewport");
    expect(Object.keys(segment)).not.toContain("generateViewport");
  }
});

describe.skipIf(skipRealWasm)("marka sayfası Next ile eşit", () => {
  it("küçük marka: iki yıl, çakışan slug'lar", async () => {
    const { doc, chart } = await same(BMW);
    expect(rows(doc)).toEqual(["520i A₺1.650.000", "520i-A₺990.000"]);
    expect(chart!.series).toEqual([{ year: 2020, price: 1320000 }, { year: 2021, price: 1900001 }]);
  });

  it("tek model yılı ve tek model: grafik, yıl seçici ve sayfalama yok", async () => {
    const { doc, chart } = await same("/hesapla/2020/citro-n");
    expect(chart).toBeUndefined();
    expect(doc.querySelector('nav[aria-label="Diğer yıllar"]')).toBeNull();
  });

  it.each([
    ["yaşlandıkça değerlenen", [[2019, [500, 700]], [2020, [300, 400]]]],
    ["buçuklu medyan ve ortalama", [[2018, [101, 100]], [2019, [100, 104, 107]], [2020, [109, 112]]]],
    ["ardışık yılı olmayan", [[2018, [100]], [2020, [200]]]],
    ["yeni yılın fiyatı 0 olan", [[2019, [100]], [2020, [0]]]],
    ["farkı olmayan", [[2019, [100]], [2020, [100]]]],
    ["eksi buçukta yuvarlanan", [[2019, [100]], [2020, [103, 102]]]],
    ["artı buçukta yuvarlanan", [[2019, [103, 102]], [2020, [100]]]],
    ["aynı fiyatlı", [[2020, [700, 500, 700, 500]], [2021, [1]]]],
    ["ortadaki fiyatları eşit ya da farklı", [[2018, [5, 5, 5, 5]], [2019, [9, 5, 5, 1]], [2020, [1, 7, 4, 9]], [2021, [3, 3, 8]], [2022, [8, 2]]]],
    ["on yıllı", Array.from({ length: 10 }, (_, i) => [2016 + i, [381938 + i * 71234, 256052 + i * 41231, 999999 + i * 12345]])],
  ] as [string, [number, number[]][]][])("%s marka", async (_ad, years) => {
    addPrices(30, "FIYATLI", years);
    await same("/hesapla/2020/fiyatli");
  });

  describe("sayfalama", () => {
    it.each([
      ["200 model", 200, "", 200, "MODEL 01"],
      ["201 model, ilk sayfa", 201, "", 200, "MODEL 01"],
      ["201 model, son sayfa", 201, "?sayfa=2", 1, "MODEL 99"],
    ])("%s", async (_ad, count, search, length, first) => {
      addBrand(d1, 31, "SINIR", numbered(count));
      const { doc } = await same(`/hesapla/2020/sinir${search}`);
      expect(rows(doc)).toHaveLength(length);
      expect(rows(doc)[0]).toMatch(new RegExp(`^${first}₺`));
      expect(doc.querySelectorAll('nav[aria-label="Model listesi sayfaları"]')).toHaveLength(count > 200 ? 1 : 0);
    });

    it("1300 modelin ilk, orta ve son sayfası", async () => {
      addBrand(d1, 32, "DEV", Array.from({ length: 1300 }, (_, i) => `TRAKTÖR ${String(i + 1).padStart(4, "0")}`));
      for (const [search, first, length] of [["", 1, 200], ["?sayfa=4", 601, 200], ["?sayfa=7", 1201, 100]] as const) {
        const { doc } = await same(`/hesapla/2020/dev${search}`);
        expect(rows(doc)).toHaveLength(length);
        expect(rows(doc)[0]).toContain(`TRAKTÖR ${String(first).padStart(4, "0")}`);
      }
      const { doc } = await bloodPage("/hesapla/2020/dev?sayfa=4");
      expect(doc.title).toBe("2020 DEV Modelleri ve Güncel Piyasa Değerleri — Sayfa 4 | Tramerli");
      expect(doc.querySelector('link[rel="canonical"]')!.getAttribute("href")).toBe("https://tramerli.com/hesapla/2020/dev?sayfa=4");
    });

    it("sayfa numarasını Next gibi okur", async () => {
      addBrand(d1, 33, "UC", numbered(401));
      const titles = [];
      for (const search of [
        "sayfa=1", "sayfa=0", "sayfa=abc", "sayfa=", "sayfa", "sayfa=-2", "sayfa=1.5", "sayfa=2.0", "sayfa=02", "sayfa=%202%20",
        "sayfa=%2B2", "sayfa=2e0", "sayfa=NaN", "sayfa=Infinity", "sayfa=1e400", "sayfa=2x", "sayfa=1_0", "sayfa=2&sayfa=3", "sayfa=1&sayfa=3",
        "sayfa=abc&sayfa=3", "SAYFA=2", "utm_source=x", "utm_source=x&sayfa=3",
      ]) titles.push([search, (await same(`/hesapla/2020/uc?${search}`)).doc.title.match(/Sayfa (\d)/)?.[1] ?? "1"]);
      expect(titles.filter(([, page]) => page !== "1")).toEqual([
        ["sayfa=2.0", "2"], ["sayfa=02", "2"], ["sayfa=%202%20", "2"], ["sayfa=%2B2", "2"], ["sayfa=2e0", "2"],
        ["sayfa=2&sayfa=3", "2"], ["utm_source=x&sayfa=3", "3"],
      ]);
    });

    it("onluk olmayan sayı yazımlarını Next'e bırakır", async () => {
      for (const value of ["0x2", "0B10", "0o2"]) expect(await runBlood(`${BMW}?sayfa=${value}`), value).toBeNull();
    });

    it("JS'in kırptığı ama ASCII olmayan boşlukları Next'e bırakır", async () => {
      for (const space of ["\u00a0", "\ufeff", "\u2003", "\u2028", "\u3000", "\u0085", "\u200b"]) {
        for (const value of [`${space}2`, `2${space}`, `2${space}3`]) {
          expect(await runBlood(`${BMW}?sayfa=${encodeURIComponent(value)}`), JSON.stringify(value)).toBeNull();
        }
      }
    });

    it("ASCII denetim karakterlerini Next'e bırakır", async () => {
      // JS'in ve Blood'ın kırptığı karakterler aynı değil.
      for (const code of [...Array(32).keys(), 127]) {
        const value = `${String.fromCharCode(code)}2`;
        expect(await runBlood(`${BMW}?sayfa=${encodeURIComponent(value)}`), JSON.stringify(value)).toBeNull();
      }
    });
  });

  it("Türkçe harfli adlar", async () => {
    addBrand(d1, 8, "TOFAŞ ŞAHİN", ["Iğdır 1.6 İ Çğüö", "Doğan"]);
    await same("/hesapla/2020/tofas-sahin");
  });

  it("adında </script>, & ve tırnak olan kayıtlar sayfayı bozmaz", async () => {
    const plain = await bloodPage(BMW);
    addBrand(d1, 9, HOSTILE_BRAND, [HOSTILE_MODEL, `Y"<i>`]);
    addPrice(d1, { brand: 9, model: 1, year: 2021 }, { ...june, price: 5 });
    const { doc } = await same(`/hesapla/2020/${slugify(HOSTILE_BRAND)}`);
    expect(rows(doc)[0]).toBe(`${HOSTILE_MODEL}₺700.000`);
    expect(doc.querySelectorAll("script")).toHaveLength(plain.doc.querySelectorAll("script").length);
  });

  it("yalnızca yarım yazılmış ayda fiyatı olan yıl, yıl seçicide yok", async () => {
    addModelYear(d1, 3, 520, 2022);
    addPrice(d1, { brand: 3, model: 520, year: 2022 }, { ...july, price: 1 });
    const { doc } = await same(BMW);
    expect(doc.querySelector('nav[aria-label="Diğer yıllar"]')!.textContent).not.toContain("2022");
  });

  it("yarım yazılmış ay sayfayı değiştirmez, tamamlanınca değiştirir", async () => {
    const before = (await same(BMW)).html;
    addPrice(d1, { brand: 3, model: 520, year: 2020 }, { ...july, price: 1 });
    expect((await same(BMW)).html).toBe(before);
    completeMonth(d1, july.period);
    expect(rows((await same(BMW)).doc)).toEqual(["520i A₺1"]);
  });

  it("yılın listesinde olmayan model sayfada da yok", async () => {
    addNames(d1, 3, null, [[900, "AAA YILSIZ"], [901, "AAB FIYATSIZ"]]);
    addPrice(d1, { brand: 3, model: 900, year: 2020 }, { ...june, price: 1 });
    addModelYear(d1, 3, 901, 2020);
    expect(rows((await same(BMW)).doc)).toEqual(["520i A₺1.650.000", "520i-A₺990.000"]);
  });

  // Sorgu markayı slug'dan tahmin eder; yanlış tahmin başka bir markanın modellerini getirir.
  it.each([
    ["başka marka", "/hesapla/2020/a-bc"],
    ["tanınmayan karakter", "/hesapla/2020/a-bc-52"],
    ["o yıl olmayan küçük kod", "/hesapla/2021/a-bc"],
  ])("marka yanlış tahmin edilince ikinci turda doğrusunu ister: %s", async (_ad, path) => {
    addBrand(d1, 50, "AB C", ["ELLI"]);
    addBrand(d1, 51, "A BC", ["ELLI BIR", "ELLI-BIR"]);
    addBrand(d1, 52, "A★BC", ["ELLI IKI"]);
    addVehicle(d1, { brand: 51, model: 1, year: 2021 }, [1, 2, 3]);
    const batch = vi.spyOn(d1, "batch");
    await runBlood(path);
    expect(batch.mock.calls.map(([statements]) => statements.length)).toEqual([2, 1]);
    await same(path);
  });

  it("aynı adlı modellerin sırası, en ucuz ve en pahalı olan Next'teki gibi", async () => {
    // Fiyatlar kod sırasıyla değil, 3, 1, 4, 2 sırasıyla yazılır.
    addNames(d1, 36, "ESIT", ["AYNI", "AYNI", "AYNI", "AYNI", "BASKA"]);
    [3, 1, 4, 2, 5].forEach((model) => {
      addModelYear(d1, 36, model, 2020);
      addPrice(d1, { brand: 36, model, year: 2020 }, { ...june, price: model % 2 ? 500 : 900 });
    });
    const { doc } = await same("/hesapla/2020/esit");
    expect([...doc.querySelectorAll('section[aria-label="Modeller"] a')].map((a) => a.getAttribute("href")!.split("/").at(-1)))
      .toEqual(["ayni-3", "ayni", "ayni-4", "ayni-2", "baska"]);
  });

  it("sayfanın fiyat dönemi, listede olmasa da ada göre ilk fiyatlı modelinkidir", async () => {
    // Aynı adlılarda önce yazılan. Kod, fiyat ve tarih sıralarının hiçbiri doğru modeli vermez.
    addNames(d1, 38, "DONEM", [[1, "B"], [2, "A"], [3, "A"], [4, "C"]]);
    for (const [model, from, price] of [[1, "2026-01-01", 1], [3, "2026-03-01", 5], [2, "2026-02-01", 9], [4, "2026-04-01", 7]] as const) {
      if (model !== 3) addModelYear(d1, 38, model, 2020);
      addPrice(d1, { brand: 38, model, year: 2020 }, { ...june, from, price });
    }
    const { doc, html } = await same("/hesapla/2020/donem");
    expect(rows(doc)).toEqual(["A₺9", "B₺1", "C₺7"]);
    expect(html).toContain("Mart 2026");
  });

  it("fiyatsız modelin slug'ı fiyatlı modelinkini değiştirir", async () => {
    addNames(d1, 37, "GIZLI", [[1, "ORTAK AD"], [2, "ORTAK-AD"]]);
    addModelYear(d1, 37, 1, 2020);
    addModelYear(d1, 37, 2, 2020);
    addPrice(d1, { brand: 37, model: 2, year: 2020 }, { ...june, price: 5 });
    const { html } = await same("/hesapla/2020/gizli");
    expect(html).toContain('href="/hesapla/2020/gizli/ortak-ad-2"');
  });

  it.each([
    ["bilinmeyen markada yıl sayfasına gider", "/hesapla/2020/yok", "/hesapla/2020"],
    ["bilinmeyen markada sayfa numarası taşınmaz", "/hesapla/2020/yok?sayfa=2", "/hesapla/2020"],
    ["o yıl modeli olmayan markada", "/hesapla/2021/citro-n", "/hesapla/2021"],
    ["katalogda olmayan yılda", "/hesapla/9999/bmw", "/hesapla/9999"],
    ["sıfırla başlayan yılda", "/hesapla/0020/bmw", "/hesapla/0020"],
    ["hiçbir modeli yılın listesinde olmayan markada", "/hesapla/2020/listesiz", "/hesapla/2020"],
    ["son sayfadan sonra ilk sayfaya gider", `${BMW}?sayfa=2`, BMW],
    ["çok büyük sayfa numarasında", `${BMW}?sayfa=1e300`, BMW],
  ])("307: %s", async (_ad, path, location) => {
    addNames(d1, 34, "LISTESIZ", ["A"]);
    addPrice(d1, { brand: 34, model: 1, year: 2020 }, { ...june, price: 5 });
    const res = (await runBlood(path))!;
    expect([res.status, res.headers.get("location")]).toEqual(await parity.nextRedirect(Page(pageArgs(path))));
    expect([res.status, res.headers.get("location")]).toEqual([307, location]);
    expect(await res.text()).toBe("");
  });

  it("next.config.ts'teki güvenlik başlıklarını yazar, cache başlığı yazmaz", async () => {
    const security = await securityHeaders();
    expect(Object.fromEntries((await runBlood(BMW))!.headers)).toEqual({ ...security, "content-type": "text/html; charset=utf-8" });
    expect(Object.fromEntries((await runBlood("/hesapla/2020/yok"))!.headers)).toEqual({ ...security, location: "/hesapla/2020" });
  });
});

describe.skipIf(skipRealWasm)("marka sayfası davranışı", () => {
  it("ada yedek HTML ile aynısını çizer, istek atmaz", async () => {
    const { doc } = await bloodPage(BMW);
    const { island } = parity.readIsland(doc, "depreciation-chart");
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
    vi.stubGlobal("fetch", vi.fn());
    document.body.innerHTML = doc.body.innerHTML;
    const fallback = document.querySelector("[data-island] > *");
    mountIslands();
    await vi.waitFor(() => expect(fallback!.isConnected).toBe(false));

    const mounted = document.querySelector("[data-island]")!;
    expect(mounted.querySelector(".h-64")!.children).toHaveLength(1);
    mounted.querySelector(".h-64")!.replaceChildren();
    expect(parity.visible(mounted)).toEqual(parity.visible(island));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("HEAD aynı durum ve başlıkları boş gövdeyle verir", async () => {
    for (const path of [BMW, "/hesapla/2020/yok", `${BMW}?sayfa=9`]) {
      const [get, head] = [await runBlood(path), await runBlood(path, undefined, { method: "HEAD" })];
      expect(head!.status).toBe(get!.status);
      expect([...head!.headers]).toEqual([...get!.headers]);
      expect(await head!.text()).toBe("");
    }
  });

  it("başka yolları ve metotları almaz, sorgu çalıştırmaz", async () => {
    const batch = vi.spyOn(d1, "batch");
    for (const path of [
      "/hesapla", "/hesapla/2020", "/hesapla/2020/", `${BMW}/`, "/hesapla/20/bmw", "/hesapla/20201/bmw", "/hesapla/2O20/bmw",
      "/hesapla/2020/BMW", "/hesapla/2020/b%6Dw", "/hesapla/2020/citro%C3%ABn", "/Hesapla/2020/bmw", "/x/hesapla/2020/bmw", "//hesapla/2020/bmw",
    ]) expect(await runBlood(path), path).toBeNull();
    for (const method of ["POST", "PUT", "OPTIONS"]) expect(await runBlood(BMW, undefined, { method })).toBeNull();
    expect(batch).not.toHaveBeenCalled();
  });

  it("bütün sorguları tek turda ister", async () => {
    const batch = vi.spyOn(d1, "batch");
    addBrand(d1, 8, "TOFAŞ ŞAHİN", ["A"]);
    for (const path of [BMW, "/hesapla/2020/tofas-sahin", "/hesapla/2020/yok"]) {
      await runBlood(path);
      expect(batch.mock.calls.splice(0).map(([statements]) => statements.length), path).toEqual([2]);
    }
  });

  it.each([1, 2])("%i. sorgu turu başarısızsa 503 döner", async (failing) => {
    addBrand(d1, 50, "★ X", ["A"]);
    const batch = d1.batch.bind(d1);
    let round = 0;
    vi.spyOn(d1, "batch").mockImplementation(async (statements) => {
      if (++round === failing) throw new Error("D1 yok");
      return batch(statements);
    });
    const res = await runBlood("/hesapla/2020/x");
    expect([res!.status, res!.headers.get("cache-control")]).toEqual([503, "no-store"]);
    expect(error).toHaveBeenCalledOnce();
    error.mockClear();
  });

  it("aynı örnekte paralel istekler kendi markasını alır, bellek büyümez", async () => {
    for (let brand = 40; brand < 60; brand++) addBrand(d1, brand, `P${brand}`, [`YALNIZ ${brand}`]);
    addVehicle(d1, { brand: 40, model: 1, year: 2021 }, [1, 2, 3]);
    const loaded = loadBlood();
    const round = () => Promise.all(Array.from({ length: 20 }, async (_, i) =>
      rows((await bloodPage(`/hesapla/2020/p${i + 40}`, loaded)).doc)));
    const expected = Array.from({ length: 20 }, (_, i) => [`YALNIZ ${i + 40}₺700.000`]);
    expect(await round()).toEqual(expected);
    const warm = loaded.memoryBytes();
    for (let i = 0; i < 10; i++) expect(await round()).toEqual(expected);
    expect(loaded.memoryBytes()).toBe(warm);
    expect(loaded.instantiate).toHaveBeenCalledOnce();
  });
});
