// Blood sayfalarının bugünkü Next sayfalarıyla karşılaştırılmasında ortak olan her şey. Kullanan test,
// "@/lib/d1" ile "next/font/google"ı kendisi mock'lar.
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Metadata } from "next";
import { expect } from "vitest";
import * as rootLayout from "@/app/layout";
import * as hesaplaLayout from "@/app/hesapla/layout";
import { getRedirectStatusCodeFromError, getURLFromRedirectError } from "next/dist/client/components/redirect";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { bloodInput } from "../worker/blood";
import type { loadBlood } from "./blood-wasm";
import { addVehicle, type TestD1 } from "./catalog-d1";
import { resolveMetadata } from "./next-metadata";

const { default: HesaplaLayout } = hesaplaLayout;
export const layouts = [rootLayout, hesaplaLayout];
export const SITE = "https://tramerli.com";
const assets = { css: ["/a.css"], js: ["/a.js"], ga_id: "" };

export const numbered = (count: number) => Array.from({ length: count }, (_, i) => `MODEL ${String(i + 1).padStart(2, "0")}`);

/** Kodu verilmeyen modeller 1'den başlayarak numaralanır. */
export function addNames(d1: TestD1, brand: number, name: string | null, models: (string | [number, string])[]) {
  if (name !== null) d1._sqlite.prepare("INSERT INTO brands (code, name) VALUES (?, ?)").run(brand, name);
  const insert = d1._sqlite.prepare("INSERT INTO models (brand_code, code, name) VALUES (?, ?, ?)");
  models.forEach((model, i) => insert.run(brand, ...(typeof model === "string" ? [i + 1, model] : model)));
}

export function addModelYear(d1: TestD1, brand: number, model: number, year: number) {
  d1._sqlite.prepare("INSERT INTO model_years (year, brand_code, model_code) VALUES (?, ?, ?)").run(year, brand, model);
}

/** 2020 model araçlarıyla bir marka; fiyatlar modele göre değişir. */
export function addBrand(d1: TestD1, brand: number, name: string, models: string[]) {
  addNames(d1, brand, name, models);
  models.forEach((_, i) => addVehicle(d1, { brand, model: i + 1, year: 2020 }, [600000 + i, 650000 + i, 700000 + i]));
}

export async function runBlood(d1: TestD1, { blood }: ReturnType<typeof loadBlood>, path: string, init?: RequestInit) {
  return blood.run(await bloodInput(new Request(SITE + path, init), assets, Date.now()), d1 as unknown as D1Database);
}

/** Blood sayfasındaki ada, hemen ardındaki props betiği ve props. */
export function readIsland<Props>(doc: Document, name: string) {
  const island = doc.querySelector(`[data-island="${name}"]`)!;
  const script = island.nextElementSibling!;
  expect(script.matches('script[type="application/json"][data-island-props]')).toBe(true);
  return { island, script, props: JSON.parse(script.textContent!) as Props };
}

/** Next'in sayfaya verdiği `searchParams`: yinelenen anahtar dizi olur. */
export function searchParamsOf(path: string): Promise<Record<string, string | string[]>> {
  const { searchParams } = new URL(SITE + path);
  const entries = [...new Set(searchParams.keys())].map((key) => {
    const values = searchParams.getAll(key);
    return [key, values.length > 1 ? values : values[0]];
  });
  return Promise.resolve(Object.fromEntries(entries));
}

/**
 * Bugünkü sayfa, app/hesapla/layout.tsx içinde. `<main>`'in doğrudan çocuklarından `placeholder`'ın öğe
 * döndürdüğü (ada) onunla değiştirilir.
 */
export async function renderNext(
  path: string, metadata: Metadata, page: ReactElement, placeholder: (child: ReactElement) => ReactElement | null,
) {
  const main = page as ReactElement<{ children: ReactNode[] }>;
  const children = main.props.children.map((child, i) =>
    isValidElement(child) ? cloneElement(placeholder(child) ?? child, { key: i }) : child);
  const html = renderToStaticMarkup(<HesaplaLayout>{cloneElement(main, undefined, children)}</HesaplaLayout>);
  return {
    metadata: await resolveMetadata(new URL(SITE + path).pathname, rootLayout.metadata, hesaplaLayout.metadata, metadata),
    content: parse(`<body>${html}`).body,
  };
}

/** `redirect()` çağıran sayfanın durumu ve adresi. */
export async function nextRedirect(page: Promise<unknown>): Promise<[number, string]> {
  const thrown = await page.catch((e: unknown) => e);
  if (!isRedirectError(thrown)) throw thrown;
  return [getRedirectStatusCodeFromError(thrown), getURLFromRedirectError(thrown)];
}

/** Blood gövdesinin, app/layout.tsx'in çizdikleri (site JSON-LD'si, üst ve alt alan) dışında kalanı. */
export function bloodContent(doc: Document): Element {
  const body = doc.body.cloneNode(true) as Element;
  body.removeAttribute("class"); // scripts/blood-shell.test.ts denetler
  for (const part of ["script", "header", "footer"]) body.querySelector(`:scope > ${part}`)!.remove();
  return body;
}

export const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
/** Etiket başına bir satır: fark okunur kalır. JSON-LD ayrıştırılıp yazılır; kaçış biçimi fark sayılmaz. */
export function lines(root: Element): string[] {
  for (const script of root.querySelectorAll("script")) script.textContent = JSON.stringify(JSON.parse(script.textContent!));
  return root.outerHTML.split(/(?=<[a-z])/);
}

type Meta = [name: string, content: string][];
const sorted = (meta: Meta) => meta.sort(([a], [b]) => (a < b ? -1 : 1));

/** Next'in etiket yazmayacağı değer: boş ya da yalnızca boş değerlerden oluşan düz nesne. `false` ve URL boş değildir. */
const isEmpty = (value: unknown): boolean =>
  value == null || (typeof value === "object" && !(value instanceof URL) && Object.values(value).every(isEmpty));
const filled = (fields: object) => Object.fromEntries(Object.entries(fields).filter(([, value]) => !isEmpty(value)));

export function nextHead({ title, description, alternates, openGraph, twitter, ...others }: Awaited<ReturnType<typeof resolveMetadata>>) {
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

export function bloodHead({ head, title }: Document) {
  const tags = [...head.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')];
  return {
    title,
    description: head.querySelector('meta[name="description"]')!.getAttribute("content"),
    canonical: head.querySelector('link[rel="canonical"]')!.getAttribute("href"),
    meta: sorted(tags.map((tag) => [(tag.getAttribute("property") ?? tag.getAttribute("name"))!, tag.getAttribute("content")!])),
  };
}

/** Bilinen fark: grafiğin içi boştur, yalnızca yeri ayrılır. */
export function withoutChart(html: string): Element {
  const root = parse(`<main>${html}</main>`).querySelector("main")!;
  for (const chart of root.querySelectorAll(".h-64")) chart.replaceChildren();
  return root;
}

/** Görünen her şey: etiketler, sınıflar, form değerleri ve metin. Tarayıcı seçili seçeneği attribute olarak yazmaz. */
export function visible(root: Element) {
  const elements = [...root.querySelectorAll("*")].map((element) =>
    [element.localName, element.getAttribute("class"), (element as HTMLInputElement).value ?? null]);
  return { elements, text: root.textContent };
}
