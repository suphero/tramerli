import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VehicleCalculatorProps } from "@/components/VehicleCalculator";
import { mountIslands } from "./main";

const props: VehicleCalculatorProps = {
  year: 2020,
  brand: { code: 3, name: "BMW", slug: "bmw" },
  model: { code: 520, name: "520I", slug: "520i" },
  priceHistory: [
    { period: "2026-05-01", price: 880000, valid_from: "2026-05-01", valid_to: "2026-06-01" },
    { period: "2026-06-01", price: 900000, valid_from: "2026-06-01", valid_to: "2026-07-01" },
  ],
  fxByPeriod: { "202606": 40 },
  initialResult: {
    current_price: 900000, total_ratio: 0, current_tramer: 0, value_with_tramer: 900000,
    price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: [],
  },
};

const chart = { series: [{ year: 2020, price: 900000 }, { year: 2021, price: 950000.5 }], label: "Medyan değer", note: "gösterge" };

const FALLBACK = "<p>yedek içerik</p>";
let errorLog: ReturnType<typeof vi.spyOn>;

function page(json: string | null, name = "vehicle-calculator") {
  document.body.innerHTML =
    `<main><div data-island="${name}">${FALLBACK}</div>` +
    (json === null ? "" : `<script type="application/json" data-island-props>${json}</script>`) +
    "</main>";
}
const pastDebounce = () => new Promise<void>((r) => setTimeout(r, 450));
const island = () => document.querySelector("[data-island]")!;

beforeEach(() => {
  // act() içinde React onUncaughtError'ı çağırmaz; ada burada tarayıcıdaki gibi çizilir.
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
  errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("mountIslands", () => {
  it("ada, gömülü JSON'la bağlanır ve fiyatı gösterir", async () => {
    page(JSON.stringify(props));
    mountIslands();
    expect(await screen.findByText("₺900.000")).toBeInTheDocument();
    expect(screen.queryByText("yedek içerik")).toBeNull();
    await pastDebounce();
    expect(fetch).not.toHaveBeenCalled();
    expect(errorLog).not.toHaveBeenCalled();
  });

  it.each([
    ["bozuk JSON'da", "{bozuk"],
    ["prop betiği yoksa", null],
    ["zorunlu prop eksikse", JSON.stringify({ ...props, model: undefined })],
    ...(["brand", "model"] as const).flatMap((key) => (["code", "name", "slug"] as const).map((field): [string, string] =>
      [`${key}.${field} eksikse`, JSON.stringify({ ...props, [key]: { ...props[key], [field]: undefined } })])),
    ["JSON nesne değilse", "null"],
    ["çizim hatasında", JSON.stringify({ ...props, initialResult: { current_price: 1, warnings: 5 } })],
  ])("%s yedek HTML yerinde kalır ve tek hata yazılır", async (_, json) => {
    page(json);
    mountIslands();
    await waitFor(() => expect(errorLog).toHaveBeenCalledTimes(1));
    expect(island().innerHTML).toBe(FALLBACK);
  });

  it("grafik adası bağlanır", async () => {
    page(JSON.stringify(chart), "depreciation-chart");
    mountIslands();
    expect(await screen.findByRole("region", { name: "Medyan değer" })).toBeInTheDocument();
    expect(screen.getByText("gösterge")).toBeInTheDocument();
    expect(screen.queryByText("yedek içerik")).toBeNull();
    expect(errorLog).not.toHaveBeenCalled();
  });

  it.each([
    ["label eksikse", "depreciation-chart", JSON.stringify({ ...chart, label: undefined })],
    ["series eksikse", "depreciation-chart", JSON.stringify({ ...chart, series: undefined })],
    ["series'in bir yılı eksikse", "depreciation-chart", JSON.stringify({ ...chart, series: [chart.series[0], { price: 1 }] })],
    ["series'in bir fiyatı sayı değilse", "depreciation-chart", JSON.stringify({ ...chart, series: [chart.series[0], { year: 2021, price: "1" }] })],
    ["props başka bir adanınsa", "depreciation-chart", JSON.stringify(props)],
    ["ada adı bilinmiyorsa", "yok", JSON.stringify(chart)],
    ["ada adı nesnelerin hazır alanıysa", "toString", JSON.stringify(chart)],
  ])("%s yedek HTML yerinde kalır ve adanın adıyla tek hata yazılır", async (_ad, name, json) => {
    page(json, name);
    mountIslands();
    await waitFor(() => expect(errorLog).toHaveBeenCalledTimes(1));
    expect(errorLog.mock.calls[0][0]).toContain(name);
    expect(island().innerHTML).toBe(FALLBACK);
  });

  it("bir adanın hatası diğerini engellemez", async () => {
    page("{bozuk");
    const broken = document.body.innerHTML;
    page(JSON.stringify(props));
    document.body.insertAdjacentHTML("afterbegin", broken);
    mountIslands();
    expect(await screen.findByText("₺900.000")).toBeInTheDocument();
    expect(errorLog).toHaveBeenCalledTimes(1);
  });
});
