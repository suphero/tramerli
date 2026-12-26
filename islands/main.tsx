import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { DepreciationChart } from "@/components/DepreciationChart";
import { VehicleCalculator, type VehicleCalculatorProps } from "@/components/VehicleCalculator";
import "./islands.css";

// Blood sayfalarındaki React adaları. Sayfa sözleşmesi:
//   <div data-island="{ISLANDS'taki ad}">…yedek HTML…</div>
//   <script type="application/json" data-island-props>{…}</script>
// Props okunamazsa ya da ada çizilirken hata olursa yedek HTML yerinde kalır.

type DepreciationChartProps = Parameters<typeof DepreciationChart>[0];

/** Adanın adı -> okunan props'u denetleyip adayı kuran fonksiyon. */
const ISLANDS = new Map<string | undefined, (props: unknown) => ReactNode>([
  ["vehicle-calculator", (props) => <VehicleCalculator {...vehicleCalculatorProps(props)} />],
  ["depreciation-chart", (props) => <DepreciationChart {...depreciationChartProps(props)} />],
]);

export function mountIslands(): void {
  for (const el of document.querySelectorAll<HTMLElement>("[data-island]")) {
    const name = el.dataset.island;
    try {
      const create = ISLANDS.get(name);
      if (!create) throw new Error("bilinmeyen ada");
      mount(el, create(readProps(el)));
    } catch (error) {
      reportError(name, error);
    }
  }
}

function readProps(el: Element): unknown {
  const script = el.nextElementSibling;
  if (!script?.matches("script[data-island-props]")) throw new Error("props betiği yok");
  return JSON.parse(script.textContent ?? "");
}

function vehicleCalculatorProps(json: unknown): VehicleCalculatorProps {
  const props = json as Partial<VehicleCalculatorProps> | null;
  if (typeof props?.year !== "number" || !isItem(props.brand) || !isItem(props.model)) {
    throw new Error("year ile brand ve model'in code, name, slug alanları zorunlu");
  }
  return props as VehicleCalculatorProps;
}

function depreciationChartProps(json: unknown): DepreciationChartProps {
  const props = json as Partial<DepreciationChartProps> | null;
  const isPoint = (point: Partial<DepreciationChartProps["series"][number]> | null) =>
    typeof point?.year === "number" && typeof point.price === "number";
  if (typeof props?.label !== "string" || !Array.isArray(props.series) || !props.series.every(isPoint)) {
    throw new Error("label ile series'in year ve price alanları zorunlu");
  }
  return props as DepreciationChartProps;
}

function isItem(item: Partial<VehicleCalculatorProps["brand"]> | undefined): boolean {
  return typeof item?.code === "number" && typeof item.name === "string" && typeof item.slug === "string";
}

function mount(el: HTMLElement, island: ReactNode): void {
  const fallback = [...el.childNodes];
  const root = createRoot(el, {
    // React hatada ağacı kaldırıp kabı boşaltır; yedek HTML geri konur.
    onUncaughtError(error) {
      el.replaceChildren(...fallback);
      reportError(el.dataset.island, error);
    },
  });
  root.render(island);
}

function reportError(name: string | undefined, error: unknown): void {
  console.error(`Ada bağlanamadı (${name}):`, error);
}

mountIslands();
