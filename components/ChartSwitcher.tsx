"use client";

import { useState } from "react";
import { ValueChart } from "@/components/ValueChart";
import { DepreciationChart } from "@/components/DepreciationChart";
import type { MonthPrice, MonthValue } from "@/lib/api";
import type { YearPrice } from "@/lib/depreciation";

/** Leaf grafiği: zaman serisi (ValueChart) ↔ yaş eğrisi (DepreciationChart) arasında
 *  segmented geçiş. İkisinden biri <2 noktaysa buton çubuğu görünmez (tek grafik);
 *  ikisi de <2 noktaysa hiçbir şey render edilmez. */
export function ChartSwitcher({
  history, series, yearPrices, highlightYear, fxByPeriod,
}: {
  history: MonthPrice[]; series?: MonthValue[]; yearPrices?: YearPrice[]; highlightYear?: number;
  fxByPeriod?: Record<string, number>;
}) {
  const hasAge = (yearPrices?.length ?? 0) >= 2;
  const hasZaman = (history?.length ?? 0) >= 2;
  const [view, setView] = useState<"zaman" | "yas">("zaman");
  if (!hasAge && hasZaman) return <ValueChart history={history} series={series} fxByPeriod={fxByPeriod} />;
  if (hasAge && !hasZaman) {
    return <DepreciationChart series={yearPrices!} highlightYear={highlightYear} label="Yıllara göre güncel değer" />;
  }
  if (!hasAge && !hasZaman) return null;

  const btn = (active: boolean) =>
    "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors " +
    (active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-secondary/60");

  return (
    <div>
      <div className="mt-5 flex justify-center">
        <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1">
          <button type="button" aria-pressed={view === "zaman"} className={btn(view === "zaman")}
            onClick={() => setView("zaman")}>
            Araç değer değişimi
          </button>
          <button type="button" aria-pressed={view === "yas"} className={btn(view === "yas")}
            onClick={() => setView("yas")}>
            Yaşa göre değer
          </button>
        </div>
      </div>
      {view === "zaman" ? (
        <ValueChart history={history} series={series} fxByPeriod={fxByPeriod} />
      ) : (
        <DepreciationChart series={yearPrices!} highlightYear={highlightYear} label="Yıllara göre güncel değer" />
      )}
    </div>
  );
}
