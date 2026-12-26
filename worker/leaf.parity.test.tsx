// Aynı adresi bugünkü Next sayfasına ve gerçek WASM'a verir. Bilinen tek fark adanın içidir: Next
// fiyatı tarayıcıda hesaplar, Blood sunucuda. O kısım, aynı props'la çizilen VehicleCalculator ile
// karşılaştırılır.
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadBlood, skipRealWasm } from "../test-support/blood-wasm";
import { addPrice, addVehicle, makeCatalogD1 } from "../test-support/catalog-d1";
import { resolveMetadata } from "../test-support/next-metadata";
import { securityHeaders } from "../test-support/security-headers";
import { bloodInput } from "./blood";

const current = vi.hoisted(() => ({ d1: undefined as unknown }));
vi.mock("@/lib/d1", () => ({ getDb: () => current.d1 }));
vi.mock("next/font/google", () => ({ IBM_Plex_Sans: () => ({ variable: "font" }) }));
import * as rootLayout from "@/app/layout";
import * as hesaplaLayout from "@/app/hesapla/layout";
import * as leafPage from "@/app/hesapla/[year]/[brand]/[model]/page";
import { tramersAsRows } from "@/components/TramerRows";
import { VehicleCalculator, type VehicleCalculatorProps } from "@/components/VehicleCalculator";
import { mountIslands } from "@/islands/main";
import { runCalculate } from "@/lib/catalog-service";
import { currentYear } from "@/lib/format";
import { getRedirectStatusCodeFromError, getURLFromRedirectError } from "next/dist/client/components/redirect";
import { isRedirectError } from "next/dist/client/components/redirect-error";

const { default: Page, generateMetadata } = leafPage;
const { default: HesaplaLayout } = hesaplaLayout;

const SITE = "https://tramerli.com";
const NOW = Date.UTC(2026, 5, 15);
const NEW_YEAR = Date.UTC(2026, 11, 31, 21); // İstanbul'da 1 Ocak 2027 00:00
const assets = { css: ["/a.css"], js: ["/a.js"], ga_id: "" };

const HOSTILE_BRAND = `A&B "C" <b>`;
const HOSTILE_MODEL = `X'</script><script>alert(1)</script>&amp;`;
const june = { period: 202606, from: "2026-06-01", to: "2026-07-01" };

let d1: ReturnType<typeof makeCatalogD1>;
let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  current.d1 = d1 = makeCatalogD1();
  addBrand(8, "TOFAŞ ŞAHİN", ["Iğdır 1.6 İ Çğüö", "Doğan"]);
  addBrand(9, HOSTILE_BRAND, [HOSTILE_MODEL, `Y"<i>`]);
  for (const count of [19, 20, 40]) addBrand(count, `M${count}`, numbered(count));
  // Tek aylık veri: zaman grafiği yok. 1'in yıl eğrisi var, 2'nin o da yok.
  addNames(10, "TEK AY", ["EGRI", "NOKTA", "KOPUK"]);
  for (const [model, year] of [[1, 2020], [1, 2021], [2, 2020], [3, 2020], [3, 2022]]) {
    addModelYear(10, model, year);
    addPrice(d1, { brand: 10, model, year }, { ...june, price: 500000 + year });
  }
  addVehicle(d1, { brand: 3, model: 520, year: 2003 }, [90000, 95000, 99000]);
  addNames(3, null, [[999, "FIYATSIZ"]]);
  addModelYear(3, 999, 2020);
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  expect(error).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const numbered = (count: number) => Array.from({ length: count }, (_, i) => `MODEL ${String(i + 1).padStart(2, "0")}`);

/** Kodu verilmeyen modeller 1'den başlayarak numaralanır. */
function addNames(brand: number, name: string | null, models: (string | [number, string])[]) {
  if (name !== null) d1._sqlite.prepare("INSERT INTO brands (code, name) VALUES (?, ?)").run(brand, name);
  const insert = d1._sqlite.prepare("INSERT INTO models (brand_code, code, name) VALUES (?, ?, ?)");
  models.forEach((model, i) => insert.run(brand, ...(typeof model === "string" ? [i + 1, model] : model)));
}

function addModelYear(brand: number, model: number, year: number) {
  d1._sqlite.prepare("INSERT INTO model_years (year, brand_code, model_code) VALUES (?, ?, ?)").run(year, brand, model);
}

/** 2020 model araçlarıyla bir marka; fiyatlar modele göre değişir. */
function addBrand(brand: number, name: string, models: string[]) {
  addNames(brand, name, models);
  models.forEach((_, i) => addVehicle(d1, { brand, model: i + 1, year: 2020 }, [600000 + i, 650000 + i, 700000 + i]));
}

async function runBlood(path: string, { blood } = loadBlood(), init?: RequestInit) {
  return blood.run(await bloodInput(new Request(SITE + path, init), assets, Date.now()), d1 as unknown as D1Database);
}

async function bloodPage(path: string, loaded = loadBlood()) {
  const res = (await runBlood(path, loaded))!;
  expect(res.status).toBe(200);
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  const island = doc.querySelector('[data-island="vehicle-calculator"]')!;
  const script = island.nextElementSibling!;
  expect(script.matches('script[type="application/json"][data-island-props]')).toBe(true);
  const props = JSON.parse(script.textContent!) as VehicleCalculatorProps;
  return { html, doc, island, script, props };
}

/** Next'in sayfaya verdiği `params` ve `searchParams`. */
function pageArgs(path: string) {
  const url = new URL(SITE + path);
  const [, , year, brand, model] = url.pathname.split("/");
  const t = url.searchParams.getAll("t");
  return {
    params: Promise.resolve({ year, brand, model }),
    searchParams: Promise.resolve({ t: t.length > 1 ? t : t[0] }),
  };
}

/** Bugünkü sayfa, app/hesapla/layout.tsx içinde; ada yerine boş kap konur ve props'u ayrıca döner. */
async function nextPage(path: string) {
  const args = pageArgs(path);
  const metadata = await resolveMetadata(new URL(SITE + path).pathname, rootLayout.metadata, hesaplaLayout.metadata, await generateMetadata(args));
  const main = (await Page(args)) as ReactElement<{ children: ReactNode[] }>;

  let props: VehicleCalculatorProps | undefined;
  const children = main.props.children.map((child, i) => {
    if (!isValidElement(child) || child.type !== VehicleCalculator) return isValidElement(child) ? cloneElement(child, { key: i }) : child;
    props = child.props as VehicleCalculatorProps;
    return <div key={i} data-island="vehicle-calculator" className="space-y-5" />;
  });
  const html = renderToStaticMarkup(<HesaplaLayout>{cloneElement(main, undefined, children)}</HesaplaLayout>);
  return { metadata, props: props!, content: parse(`<body>${html}`).body };
}

/** Blood gövdesinin, app/layout.tsx'in çizdikleri (site JSON-LD'si, üst ve alt alan) dışında kalanı. */
function bloodContent(doc: Document): Element {
  const body = doc.body.cloneNode(true) as Element;
  body.removeAttribute("class"); // scripts/blood-shell.test.ts denetler
  for (const part of ["script", "header", "footer"]) body.querySelector(`:scope > ${part}`)!.remove();
  return body;
}

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
/** Etiket başına bir satır: fark okunur kalır. JSON-LD ayrıştırılıp yazılır; kaçış biçimi fark sayılmaz. */
function lines(root: Element): string[] {
  for (const script of root.querySelectorAll("script")) script.textContent = JSON.stringify(JSON.parse(script.textContent!));
  return root.outerHTML.split(/(?=<[a-z])/);
}

type Meta = [name: string, content: string][];
const sorted = (meta: Meta) => meta.sort(([a], [b]) => (a < b ? -1 : 1));

/** Next'in etiket yazmayacağı değer: boş ya da yalnızca boş değerlerden oluşan düz nesne. `false` ve URL boş değildir. */
const isEmpty = (value: unknown): boolean =>
  value == null || (typeof value === "object" && !(value instanceof URL) && Object.values(value).every(isEmpty));
const filled = (fields: object) => Object.fromEntries(Object.entries(fields).filter(([, value]) => !isEmpty(value)));

function nextHead({ title, description, alternates, openGraph, twitter, ...others }: Awaited<ReturnType<typeof nextPage>>["metadata"]) {
  const { canonical, ...otherAlternates } = alternates!;
  // Blood'un yazmadığı bir alan (robots, keywords, hreflang…) eklenirse burada kırılır. Tek istisna metadataBase:
  // etiket değildir, adresleri mutlak yapar. Dosyadan gelen ikonları (app/icon.svg) Next burada vermez.
  expect(filled({ ...others, metadataBase: null }), "Blood'un yazmadığı metadata").toEqual({});
  expect(filled(otherAlternates), "Blood'un yazmadığı alternates").toEqual({});

  const meta: Meta = [];
  for (const [prefix, card] of [["og", openGraph], ["twitter", twitter]] as const) {
    // Bilinmeyen bir alan eklenirse adıyla listeye girer ve test kırılır.
    for (const [key, value] of Object.entries(card!)) {
      if (value === null) continue;
      if (key === "title") meta.push([`${prefix}:title`, value.absolute]);
      else if (key === "siteName") meta.push([`${prefix}:site_name`, value]);
      else if (key === "images") {
        for (const { url, ...size } of value) {
          meta.push([`${prefix}:image`, String(url)]);
          for (const [name, n] of Object.entries(size)) meta.push([`${prefix}:image:${name}`, String(n)]);
        }
      } else meta.push([`${prefix}:${key}`, String(value)]);
    }
  }
  return { title: title!.absolute, description, canonical: String(canonical!.url), meta: sorted(meta) };
}

function bloodHead({ head, title }: Document) {
  const tags = [...head.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')];
  return {
    title,
    description: head.querySelector('meta[name="description"]')!.getAttribute("content"),
    canonical: head.querySelector('link[rel="canonical"]')!.getAttribute("href"),
    meta: sorted(tags.map((tag) => [(tag.getAttribute("property") ?? tag.getAttribute("name"))!, tag.getAttribute("content")!])),
  };
}

/** Bilinen farklar: grafiğin içi boştur, yaş eğrisinin altındaki ortalama yazılmaz; ikisinin de yeri ayrılır. */
function withoutChart(html: string): Element {
  const root = parse(`<main>${html}</main>`).querySelector("main")!;
  for (const chart of root.querySelectorAll(".h-64")) chart.replaceChildren();
  for (const average of root.querySelectorAll("section > p.text-center")) average.textContent = "\u00a0";
  return root;
}

/** Görünen her şey: etiketler, sınıflar, form değerleri ve metin. Tarayıcı seçili seçeneği attribute olarak yazmaz. */
function visible(root: Element) {
  const elements = [...root.querySelectorAll("*")].map((element) =>
    [element.localName, element.getAttribute("class"), (element as HTMLInputElement).value ?? null]);
  return { elements, text: root.textContent };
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

const slugOf = async (name: string) => (await import("@/lib/slug")).slugify(name);
const BMW = "/hesapla/2020/bmw/520i-a";
const query = (...records: string[]) => `?${new URLSearchParams(records.map((record) => ["t", record]))}`;
const eleven = Array.from({ length: 11 }, (_, i) => `2024-${String((i % 12) + 1).padStart(2, "0")}-15:${1000 + i}`);

it("Next'e Blood'un yazmadığı bir viewport verilmez", () => {
  for (const segment of [rootLayout, hesaplaLayout, leafPage]) {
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

  it("fiyat eskimişken de eşit", async () => {
    vi.setSystemTime(Date.UTC(2026, 6, 11));
    const { blood } = loadBlood();
    const run = async (now: number) => {
      const res = await blood.run(await bloodInput(new Request(SITE + BMW), assets, now), d1 as unknown as D1Database);
      return parse(await res!.text()).querySelector("[data-island]")!;
    };
    const { props } = await bloodPage(BMW);
    const stale = await run(Date.now());
    expect(stale.textContent).toContain("GÜNCEL DEĞİL");
    expect(lines(withoutChart(stale.innerHTML))).toEqual(lines(withoutChart(renderToStaticMarkup(<VehicleCalculator {...props} />))));
    expect((await run(Date.now() - 1)).textContent).not.toContain("GÜNCEL DEĞİL");
  });

  it("adında </script>, & ve tırnak olan model sayfayı bozmaz", async () => {
    const plain = await bloodPage(BMW);
    const path = `/hesapla/2020/${await slugOf(HOSTILE_BRAND)}/${await slugOf(HOSTILE_MODEL)}`;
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
    const thrown = await Page(pageArgs(path)).catch((e: unknown) => e);
    if (!isRedirectError(thrown)) throw thrown;
    const res = (await runBlood(path))!;
    expect([res.status, res.headers.get("location")]).toEqual([getRedirectStatusCodeFromError(thrown), getURLFromRedirectError(thrown)]);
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
    expect(visible(mounted)).toEqual(visible(page.island));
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
      `${BMW}/`, `${BMW}/x`, "/hesapla/2020/bmw", "/hesapla/2020/bmw/", "/hesapla/2020//520i-a", "/hesapla/20/bmw/520i-a",
      "/hesapla/20201/bmw/520i-a", "/hesapla/2O20/bmw/520i-a", "/hesapla/2020/BMW/520i-a", "/hesapla/2020/bmw/520I-A",
      "/hesapla/2020/bmw/520i%2Da", "/hesapla/2020/bmw/%C5%9Fahin", "/hesapla/2020/bmw/520i_a", "/Hesapla/2020/bmw/520i-a",
      "/x/hesapla/2020/bmw/520i-a", "/",
    ]) expect(await runBlood(path), path).toBeNull();
    for (const method of ["POST", "PUT", "OPTIONS"]) expect(await runBlood(BMW, undefined, { method })).toBeNull();
    expect(batch).not.toHaveBeenCalled();
  });

  it("sorguları üç turda, en eski fiyatı yalnızca gerekince dördüncüde ister", async () => {
    const batch = vi.spyOn(d1, "batch");
    const rounds = () => batch.mock.calls.splice(0).map(([statements]) => statements.length);
    await runBlood(BMW + query("2026-05-10:5"));
    expect(rounds()).toEqual([1, 1, 6]);
    await runBlood(BMW + query("2020-01-01:5", "2026-05-10:5", "2020-02-01:5"));
    expect(rounds()).toEqual([1, 1, 8, 1]);
    await runBlood("/hesapla/2020/yok/x");
    expect(rounds()).toEqual([1]);
  });

  it.each([1, 2, 3, 4])("%i. sorgu turu başarısızsa 503 döner", async (failing) => {
    const batch = d1.batch.bind(d1);
    let round = 0;
    vi.spyOn(d1, "batch").mockImplementation(async (statements) => {
      if (++round === failing) throw new Error("D1 yok");
      return batch(statements);
    });
    const res = await runBlood(BMW + query("2020-01-01:5"));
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
