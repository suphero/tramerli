import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { VehicleCalculator, type VehicleCalculatorProps } from "@/components/VehicleCalculator";
import "./islands.css";

// Blood sayfalarındaki React adaları. Sayfa sözleşmesi:
//   <div data-island="vehicle-calculator" class="space-y-5">…yedek HTML…</div>
//   <script type="application/json" data-island-props>{…}</script>
// Props okunamazsa ya da ada çizilirken hata olursa yedek HTML yerinde kalır.

export function mountIslands(): void {
  for (const el of document.querySelectorAll('[data-island="vehicle-calculator"]')) {
    try {
      mount(el, <VehicleCalculator {...readProps(el)} />);
    } catch (error) {
      reportError(error);
    }
  }
}

function readProps(el: Element): VehicleCalculatorProps {
  const script = el.nextElementSibling;
  if (!script?.matches("script[data-island-props]")) throw new Error("props betiği yok");
  const props: Partial<VehicleCalculatorProps> | null = JSON.parse(script.textContent ?? "");
  if (typeof props?.year !== "number" || !isItem(props.brand) || !isItem(props.model)) {
    throw new Error("year ile brand ve model'in code, name, slug alanları zorunlu");
  }
  return props as VehicleCalculatorProps;
}

function isItem(item: Partial<VehicleCalculatorProps["brand"]> | undefined): boolean {
  return typeof item?.code === "number" && typeof item.name === "string" && typeof item.slug === "string";
}

function mount(el: Element, island: ReactNode): void {
  const fallback = [...el.childNodes];
  const root = createRoot(el, {
    // React hatada ağacı kaldırıp kabı boşaltır; yedek HTML geri konur.
    onUncaughtError(error) {
      el.replaceChildren(...fallback);
      reportError(error);
    },
  });
  root.render(island);
}

function reportError(error: unknown): void {
  console.error("Hesaplayıcı adası bağlanamadı:", error);
}

mountIslands();
