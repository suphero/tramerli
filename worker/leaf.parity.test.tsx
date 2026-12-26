// Aynı adresi bugünkü Next sayfasına ve gerçek WASM'a verir. Bilinen tek fark adanın içidir: Next
// fiyatı tarayıcıda hesaplar, Blood sunucuda. O kısım, aynı props'la çizilen VehicleCalculator ile
// karşılaştırılır.
import { renderToStaticMarkup } from "react-dom/server";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadBlood, skipRealWasm } from "../test-support/blood-wasm";
import { addPrice, addVehicle, makeCatalogD1 } from "../test-support/catalog-d1";
import { securityHeaders } from "../test-support/security-headers";

const current = vi.hoisted(() => ({ d1: undefined as unknown }));
vi.mock("@/lib/d1", () => ({ getDb: () => current.d1 }));
vi.mock("next/font/google", () => ({ IBM_Plex_Sans: () => ({ variable: "font" }) }));
import * as leafPage from "@/app/hesapla/[year]/[brand]/[model]/page";
import { tramersAsRows } from "@/components/TramerRows";
import { VehicleCalculator, type VehicleCalculatorProps } from "@/components/VehicleCalculator";
import { mountIslands } from "@/islands/main";
import { runCalculate } from "@/lib/catalog-service";
import { currentYear } from "@/lib/format";
import { slugify } from "@/lib/slug";
import * as parity from "../test-support/page-parity";

const { default: Page, generateMetadata } = leafPage;
const { addBrand, addModelYear, addNames, bloodContent, bloodHead, lines, nextHead, numbered, parse } = parity;

const NOW = Date.UTC(2026, 5, 15);
const NEW_YEAR = Date.UTC(2026, 11, 31, 21); // İstanbul'da 1 Ocak 2027 00:00

const HOSTILE_BRAND = `A&B "C" <b>`;
const HOSTILE_MODEL = `X'</script><script>alert(1)</script>&amp;`;
const june = { period: 202606, from: "2026-06-01", to: "2026-07-01" };

let d1: ReturnType<typeof makeCatalogD1>;
let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  current.d1 = d1 = makeCatalogD1();
  addBrand(d1, 8, "TOFAŞ ŞAHİN", ["Iğdır 1.6 İ Çğüö", "Doğan"]);
  addBrand(d1, 9, HOSTILE_BRAND, [HOSTILE_MODEL, `Y"<i>`]);
  for (const count of [19, 20, 40]) addBrand(d1, count, `M${count}`, numbered(count));
  // Tek aylık veri: zaman grafiği yok. 1'in yıl eğrisi var, 2'nin o da yok.
  addNames(d1, 10, "TEK AY", ["EGRI", "NOKTA", "KOPUK"]);
  for (const [model, year] of [[1, 2020], [1, 2021], [2, 2020], [3, 2020], [3, 2022]]) {
    addModelYear(d1, 10, model, year);
    addPrice(d1, { brand: 10, model, year }, { ...june, price: 500000 + year });
  }
  addVehicle(d1, { brand: 3, model: 520, year: 2003 }, [90000, 95000, 99000]);
  addNames(d1, 3, null, [[999, "FIYATSIZ"]]);
  addModelYear(d1, 3, 999, 2020);
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  expect(error).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const runBlood = (path: string, loaded = loadBlood(), init?: RequestInit) => parity.runBlood(d1, loaded, path, init);

async function bloodPage(path: string, loaded = loadBlood()) {
  const res = (await runBlood(path, loaded))!;
  expect(res.status).toBe(200);
  const html = await res.text();
  const doc = parse(html);
  const { island, script, props } = parity.readIsland<VehicleCalculatorProps>(doc, "vehicle-calculator");
  return { html, doc, island, script, props };
}

function pageArgs(path: string) {
  const [, , year, brand, model] = path.split("?")[0].split("/");
  return { params: Promise.resolve({ year, brand, model }), searchParams: parity.searchParamsOf(path) };
}

/** Bugünkü sayfa; ada yerine boş kap konur ve props'u ayrıca döner. */
async function nextPage(path: string) {
  const args = pageArgs(path);
  let props: VehicleCalculatorProps | undefined;
  const page = await parity.renderNext(path, await generateMetadata(args), await Page(args), (child) => {
    if (child.type !== VehicleCalculator) return null;
    props = child.props as VehicleCalculatorProps;
    return <div data-island="vehicle-calculator" className="space-y-5" />;
  });
  return { ...page, props: props! };
}

/** Bir bilinen fark daha: yaş eğrisinin altındaki ortalama yazılmaz, yeri ayrılır. */
function withoutChart(html: string): Element {
  const root = parity.withoutChart(html);
  for (const average of root.querySelectorAll("section > p.text-center")) average.textContent = "\u00a0";
  return root;
}

/** Yıl kutusunda seçili olan ve listenin başındaki ("Yıl" seçeneğinden sonraki) yıl. */
const yearSelect = (select: Element) =>
  ({ selected: (select as HTMLInputElement).value, newest: select.querySelectorAll("option")[1].textContent });

/** Sayfanın her yerinin Next ile eşit olduğunu doğrular; Blood sayfasını döner. */
async function same(path: string) {
  const [next, page] = [await nextPage(path), await bloodPage(path)];
  const { initialTramers, initialResult, ...props } = page.props;

  expect(bloodHead(page.doc)).toEqual(nextHead(next.metadata));
  // renderedYear yalnızca hidrasyon içindir; ada hidrasyonla değil, yeniden çizilerek bağlanır.
  expect(next.props.renderedYear).toBe(currentYear());
  expect(props).toEqual({ ...next.props, initialTramers: undefined, renderedYear: undefined });
  expect(initialTramers).toEqual(tramersAsRows(next.props.initialTramers, props.year));
  expect(initialResult).toEqual(await runCalculate(d1 as never, {
    brand_code: props.brand.code, model_code: props.model.code, year: props.year, tramers: initialTramers!,
  }));
  expect(lines(withoutChart(page.island.innerHTML))).toEqual(
    lines(withoutChart(renderToStaticMarkup(<VehicleCalculator {...page.props} />))),
  );

  page.script.remove();
  const content = bloodContent(page.doc);
  content.querySelector("[data-island]")!.replaceChildren();
  expect(lines(content)).toEqual(lines(next.content));
  return { ...page, next };
}

const BMW = "/hesapla/2020/bmw/520i-a";
const query = (...records: string[]) => `?${new URLSearchParams(records.map((record) => ["t", record]))}`;
const eleven = Array.from({ length: 11 }, (_, i) => `2024-${String((i % 12) + 1).padStart(2, "0")}-15:${1000 + i}`);

it("Next'e Blood'un yazmadığı bir viewport verilmez", () => {
  for (const segment of [...parity.layouts, leafPage]) {
    expect(Object.keys(segment)).not.toContain("viewport");
    expect(Object.keys(segment)).not.toContain("generateViewport");
  }
});

describe.skipIf(skipRealWasm)("araç sayfası Next ile eşit", () => {
  it.each([
    ["t yok", BMW],
    ["geçerli t", BMW + query("2026-05-10:10000")],
    ["birkaç t", BMW + query("2026-05-10:10000", "2024-01-15:250000", "2026-04-30:7")],
    ["bozuk t", BMW + query("x", "2023-02-29:5", "2026-05-10:-1", "2026-05-10:1.5", ":5", "")],
    ["bozuk ve geçerli t", BMW + query("x", "2026-05-10:10000")],
    ["11 adet t", BMW + query(...eleven)],
    ["yalnızca ilk 10'u araçtan eski olan 11 t", BMW + query(...Array(10).fill("2019-05-01:5"), "2026-05-10:5")],
    ["araç yılından eski t", BMW + query("2015-06-01:50000", "2026-05-10:10000")],
    ["gelecek yıla ait t", BMW + query("2027-01-01:50000")],
    ["tutarı 0 olan t", BMW + query("2026-05-10:0", "2026-05-11:5")],
    ["bütün fiyatlardan eski t", BMW + query("2020-01-01:100000")],
    ["fiyattan büyük tutar", BMW + query("2026-05-10:9000000")],
    ["yıl listesinde olmayan t", "/hesapla/2003/bmw/520i-a" + query("2004-05-10:5")],
    ["başka parametreler", `${BMW}?utm_source=x&T=2026-05-10:5`],
    ["paylaşım linki", `${BMW}?paylas=1`],
    ["değeri boş paylaşım linki", `${BMW}?paylas=`],
    ["kayıtlı paylaşım linki", `${BMW}${query("2026-05-10:10000")}&paylas=1`],
    ["adı farklı yazılmış paylaşım linki", `${BMW}?Paylas=1`],
    ["slug'ı çakışan model", "/hesapla/2020/bmw/520i-a-521"],
    ["tek model yılı, komşusuz", "/hesapla/2020/citro-n/c3"],
    ["Türkçe harfli adlar", "/hesapla/2020/tofas-sahin/igdir-1-6-i-cguo"],
    ["19 modelde tüm modeller bağlantısı yok", "/hesapla/2020/m19/model-10"],
    ["20 modelde var", "/hesapla/2020/m20/model-10"],
    ["40 modelin ilki", "/hesapla/2020/m40/model-01"],
    ["40 modelin ortası", "/hesapla/2020/m40/model-20"],
    ["40 modelin sonu", "/hesapla/2020/m40/model-40"],
    ["yalnızca yaş eğrisi", "/hesapla/2020/tek-ay/egri"],
    ["yaş eğrisinde ardışık yıl yok", "/hesapla/2020/tek-ay/kopuk"],
    ["grafik yok", "/hesapla/2020/tek-ay/nokta"],
  ])("%s", async (_ad, path) => {
    await same(path);
  });

  it.each([
    ["hemen önce 2027 kaydı elenir", NEW_YEAR - 1, ["2026"], ["2026"]],
    ["2027 kaydı kalır ve seçilebilir", NEW_YEAR, ["2027", "2026"], ["2027", "2027"]],
  ])("İstanbul'da yılbaşı: %s", async (_ad, now, selected, newest) => {
    vi.setSystemTime(now);
    const { island } = await same(BMW + query("2027-01-01:50000", "2026-05-01:5"));
    const selects = [...island.querySelectorAll('[aria-label="Yıl"]')].map(yearSelect);
    expect(selects.map((select) => select.selected)).toEqual(selected);
    expect(selects.map((select) => select.newest)).toEqual(newest);
  });

  // Sorgu kodu slug'dan tahmin eder. Yanlış tahmin başka bir aracın fiyatlarını getirir; sayfa yine doğru olmalı.
  describe("kodun tahmin edilemediği adresler", () => {
    beforeEach(() => {
      addBrand(d1, 50, "AB C", ["1.16", "11.6", "BAŞKA"]);
      addBrand(d1, 51, "A BC", ["1.16", "11.6", "ORTAK", "x★y", "ORTAK", "ÇOK.(NOKTALI)/X", "116"]);
      addBrand(d1, 52, "A★BC", ["TEK", "x★y"]);
      addVehicle(d1, { brand: 51, model: 1, year: 2021 }, [1, 2, 3]);
    });

    it.each([
      ["markanın tahmini başka marka", "/hesapla/2020/a-bc/1-16", [4, 3]],
      ["markanın ve modelin tahmini yanlış", "/hesapla/2020/a-bc/11-6", [4, 3, 2]],
      ["yalnızca modelin tahmini başka model", "/hesapla/2020/ab-c/11-6", [4, 2]],
      ["slug'ı kod taşıyan model", "/hesapla/2020/a-bc/ortak-5", [4, 3, 2]],
      ["sorgunun tanımadığı karakter modelde", "/hesapla/2020/a-bc/x-y", [4, 3, 2]],
      ["sorgunun tanımadığı karakter ikisinde de", "/hesapla/2020/a-bc-52/x-y", [4, 3, 2]],
      ["art arda noktalama tahmini bozmaz", "/hesapla/2020/a-bc/cok-noktali-x", [4, 3]],
      ["markası o yıl olmayan küçük kod", "/hesapla/2021/a-bc/1-16", [4, 3]],
    ])("%s", async (_ad, path, rounds) => {
      const batch = vi.spyOn(d1, "batch");
      await runBlood(path);
      expect(batch.mock.calls.map(([statements]) => statements.length)).toEqual(rounds);
      await same(path);
    });

    it("yanlış tahminde de olmayan model 307 alır", async () => {
      const path = "/hesapla/2020/a-bc/baska";
      const res = (await runBlood(path))!;
      expect([res.status, res.headers.get("location")]).toEqual(await parity.nextRedirect(Page(pageArgs(path))));
    });
  });

  it("fiyat eskimişken de eşit", async () => {
    const staleFrom = Date.UTC(2026, 6, 11);
    vi.setSystemTime(staleFrom);
    const loaded = loadBlood();
    const run = async (now: number) => {
      vi.setSystemTime(now);
      const res = await runBlood(BMW, loaded);
      return parse(await res!.text()).querySelector("[data-island]")!;
    };
    const { props } = await bloodPage(BMW);
    const stale = await run(staleFrom);
    expect(stale.textContent).toContain("GÜNCEL DEĞİL");
    expect(lines(withoutChart(stale.innerHTML))).toEqual(lines(withoutChart(renderToStaticMarkup(<VehicleCalculator {...props} />))));
    expect((await run(staleFrom - 1)).textContent).not.toContain("GÜNCEL DEĞİL");
  });

  it("yalnızca eski ya da yarım yazılmış ayda fiyatı olan model yılları seçenek değildir", async () => {
    addPrice(d1, { brand: 3, model: 520, year: 2019 }, { period: 202605, from: "2026-05-01", to: "2026-06-01", price: 1 });
    addPrice(d1, { brand: 3, model: 520, year: 2022 }, { period: 202607, from: "2026-07-01", to: "2026-08-01", price: 1 });
    const { doc } = await same(BMW);
    expect([...doc.querySelectorAll('nav[aria-label="Diğer yıllar"] > :not(:first-child)')].map((year) => year.textContent)).toEqual(["2021", "2020", "2003"]);
  });

  it("adında </script>, & ve tırnak olan model sayfayı bozmaz", async () => {
    const plain = await bloodPage(BMW);
    const path = `/hesapla/2020/${slugify(HOSTILE_BRAND)}/${slugify(HOSTILE_MODEL)}`;
    const { doc, props } = await same(path);
    expect(doc.querySelector("h1")!.textContent).toBe(`2020 ${HOSTILE_BRAND} ${HOSTILE_MODEL} kaç para eder?`);
    expect(props.model.name).toBe(HOSTILE_MODEL);
    // `same` props betiğini kaldırdı.
    expect(doc.querySelectorAll("script")).toHaveLength(plain.doc.querySelectorAll("script").length - 1);
  });

  it.each([
    ["bilinmeyen modelde 307 ile marka sayfasına gider", "/hesapla/2020/bmw/yok", "/hesapla/2020/bmw"],
    ["bilinmeyen markada 307 ile /hesapla/2020/yok'a gider", "/hesapla/2020/yok/x", "/hesapla/2020/yok"],
    ["fiyatı olmayan araçta marka sayfasına gider", "/hesapla/2020/bmw/fiyatsiz", "/hesapla/2020/bmw"],
    ["katalogda olmayan yılda", "/hesapla/9999/bmw/520i-a", "/hesapla/9999/bmw"],
    ["sıfırla başlayan yılda", "/hesapla/0020/bmw/520i-a", "/hesapla/0020/bmw"],
    ["sorgu parametresi taşınmaz", `/hesapla/2020/bmw/yok${query("2026-05-10:5")}`, "/hesapla/2020/bmw"],
  ])("%s", async (_ad, path, location) => {
    const res = (await runBlood(path))!;
    expect([res.status, res.headers.get("location")]).toEqual(await parity.nextRedirect(Page(pageArgs(path))));
    expect([res.status, res.headers.get("location")]).toEqual([307, location]);
    expect(await res.text()).toBe("");
  });

  it("next.config.ts'teki güvenlik başlıklarını yazar, cache başlığı yazmaz", async () => {
    const security = await securityHeaders();
    expect(Object.keys(security)).toHaveLength(4);
    const page = await runBlood(BMW);
    expect(Object.fromEntries(page!.headers)).toEqual({ ...security, "content-type": "text/html; charset=utf-8" });
    const redirect = await runBlood("/hesapla/2020/bmw/yok");
    expect(Object.fromEntries(redirect!.headers)).toEqual({ ...security, location: "/hesapla/2020/bmw" });
  });
});

describe.skipIf(skipRealWasm)("araç sayfası davranışı", () => {
  it("fiyat JavaScript olmadan gövdede görünür", async () => {
    const { island } = await bloodPage(BMW);
    expect(island.textContent).toContain("2020 BMW 520i A");
    expect(island.textContent).toContain("₺1.650.000");
  });

  it.each([
    ["t yok", "", "₺1.650.000"],
    ["elle yazılmış link", query("2024-01-15:1000"), "₺1.648.900"],
    ["tutarı 0 ve araçtan eski kayıtlar", query("2026-05-10:0", "2015-01-01:7", "2026-05-20:160000"), "₺1.485.000"],
    ["11 kayıt", query(...eleven), "₺1.638.9"],
  ])("ada açılışta istek atmaz ve yedek HTML ile aynısını çizer: %s", async (_ad, search, price) => {
    const page = await bloodPage(BMW + search);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
    vi.stubGlobal("fetch", vi.fn());
    document.body.innerHTML = page.doc.body.innerHTML;
    const fallback = document.querySelector("[data-island] > *");
    mountIslands();
    await vi.waitFor(() => expect(fallback!.isConnected).toBe(false));

    await new Promise((resolve) => setTimeout(resolve, 450)); // useTramerCalculation'ın beklemesi: 350 ms
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getAllByText((text) => text.startsWith(price)).length).toBeGreaterThan(0);
    const mounted = document.querySelector("[data-island]")!;
    for (const chart of mounted.querySelectorAll(".h-64")) chart.replaceChildren();
    expect(parity.visible(mounted)).toEqual(parity.visible(page.island));
  });

  it("yılbaşından önce üretilen sayfa sonra açılınca seçili yıl kalır, 2027 eklenir", async () => {
    vi.setSystemTime(NEW_YEAR - 1);
    const page = await bloodPage(BMW + query("2026-05-01:5"));
    vi.setSystemTime(NEW_YEAR);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
    document.body.innerHTML = page.doc.body.innerHTML;
    const fallback = screen.getByLabelText("Yıl");
    expect(yearSelect(fallback)).toEqual({ selected: "2026", newest: "2026" });
    mountIslands();
    await vi.waitFor(() => expect(fallback.isConnected).toBe(false));
    expect(yearSelect(screen.getByLabelText("Yıl"))).toEqual({ selected: "2026", newest: "2027" });
  });

  it("HEAD aynı durum ve başlıkları boş gövdeyle verir", async () => {
    for (const path of [BMW, "/hesapla/2020/bmw/yok"]) {
      const [get, head] = [await runBlood(path), await runBlood(path, undefined, { method: "HEAD" })];
      expect(head!.status).toBe(get!.status);
      expect([...head!.headers]).toEqual([...get!.headers]);
      expect(await head!.text()).toBe("");
    }
  });

  it("başka yolları ve metotları almaz, sorgu çalıştırmaz", async () => {
    const batch = vi.spyOn(d1, "batch");
    for (const path of [
      `${BMW}/`, `${BMW}/x`, "/hesapla/2020/bmw/", "/hesapla/2020//520i-a", "/hesapla/20/bmw/520i-a",
      "/hesapla/20201/bmw/520i-a", "/hesapla/2O20/bmw/520i-a", "/hesapla/2020/BMW/520i-a", "/hesapla/2020/bmw/520I-A",
      "/hesapla/2020/bmw/520i%2Da", "/hesapla/2020/bmw/%C5%9Fahin", "/hesapla/2020/bmw/520i_a", "/Hesapla/2020/bmw/520i-a",
      "/x/hesapla/2020/bmw/520i-a", "/",
    ]) expect(await runBlood(path), path).toBeNull();
    for (const method of ["POST", "PUT", "OPTIONS"]) expect(await runBlood(BMW, undefined, { method })).toBeNull();
    expect(batch).not.toHaveBeenCalled();
  });

  it("bütün sorguları tek turda ister", async () => {
    const batch = vi.spyOn(d1, "batch");
    const rounds = () => batch.mock.calls.splice(0).map(([statements]) => statements.length);
    for (const path of [BMW, BMW + query("2020-01-01:5", "2026-05-10:5"), "/hesapla/2020/tofas-sahin/igdir-1-6-i-cguo", "/hesapla/2020/yok/x", "/hesapla/2020/bmw/yok"]) {
      await runBlood(path);
      expect(rounds(), path).toEqual([4]);
    }
  });

  it.each([1, 2, 3])("%i. sorgu turu başarısızsa 503 döner", async (failing) => {
    addBrand(d1, 50, "★ X", ["A★B"]);
    const batch = d1.batch.bind(d1);
    let round = 0;
    vi.spyOn(d1, "batch").mockImplementation(async (statements) => {
      if (++round === failing) throw new Error("D1 yok");
      return batch(statements);
    });
    const res = await runBlood("/hesapla/2020/x/a-b");
    expect([res!.status, res!.headers.get("cache-control")]).toEqual([503, "no-store"]);
    expect(error).toHaveBeenCalledOnce();
    error.mockClear();
  });

  it("aynı örnekte 20 paralel istek kendi aracını alır", async () => {
    const loaded = loadBlood();
    const models = numbered(20).map((_, i) => i + 1);
    const pages = await Promise.all(models.map((model) =>
      bloodPage(`/hesapla/2020/m40/model-${String(model).padStart(2, "0")}${query(`2020-01-01:${model * 1000}`)}`, loaded)));

    for (const [i, { doc, props }] of pages.entries()) {
      expect(doc.querySelector("h1")!.textContent).toBe(`2020 M40 ${numbered(20)[i]} kaç para eder?`);
      expect(props.initialResult).toEqual(await runCalculate(d1 as never, {
        brand_code: 40, model_code: i + 1, year: 2020, tramers: [{ date: "2020-01-01", amount: (i + 1) * 1000 }],
      }));
    }
    expect(new Set(pages.map(({ props }) => props.initialResult!.total_ratio)).size).toBe(20);
    expect(loaded.instantiate).toHaveBeenCalledOnce();
  });

  it("sayfa üretirken bellek büyümez", async () => {
    const loaded = loadBlood();
    const run = (i: number) => runBlood(BMW + query(...eleven.slice(0, i % 11)), loaded);
    for (let i = 0; i < 22; i++) await run(i);
    const warm = loaded.memoryBytes();
    for (let i = 0; i < 500; i++) await run(i);
    expect(loaded.memoryBytes()).toBe(warm);
    expect(loaded.instantiate).toHaveBeenCalledOnce();
  });
});
