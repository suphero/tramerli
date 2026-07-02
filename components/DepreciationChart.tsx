"use client";

import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
} from "recharts";
import { avgYearlyDrop, type YearPrice } from "@/lib/depreciation";
import { formatCurrency, formatSignedPercent } from "@/lib/format";
import { paddedYDomain } from "@/components/ValueChart";

type Row = { year: number; price: number; prevPrice: number | null; prevYear: number | null };

type DotProps = { cx?: number; cy?: number; payload?: Row };

type ChartTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload?: Row }>;
};

export function ChartTooltip({ active, payload }: ChartTooltipProps) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  // Yaşlanma yönü (spec İlke #3): fark = eski − yeni, payda = yeni fiyat — özet satırıyla aynı dil.
  const diff = row.prevPrice !== null ? row.prevPrice - row.price : null;
  const ratio = diff !== null && row.price > 0 ? diff / row.price : null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{row.year} model</div>
      <div className="tabular-nums">{formatCurrency(row.price)}</div>
      {diff !== null && ratio !== null && (
        <div className={"tabular-nums " + (diff < 0 ? "text-destructive" : "text-[#1F7A54]")}>
          Bir yaş eskisi ({row.prevYear}): {diff < 0 ? "−" : "+"}
          {formatCurrency(Math.abs(diff))} ({formatSignedPercent(ratio)})
        </div>
      )}
    </div>
  );
}

/** Yaş (model yılı) → güncel TSB değeri eğrisi. Yalnız güncel dönem kesiti;
 *  2 noktadan itibaren gösterilir (spec ilkeleri). */
export function DepreciationChart({
  series, highlightYear, label, note,
}: {
  series: YearPrice[]; highlightYear?: number; label: string; note?: string;
}) {
  if (!series || series.length < 2) return null;
  const sorted = [...series].sort((a, b) => a.year - b.year);
  const rows: Row[] = sorted.map((p, i) => {
    const prev = i > 0 && sorted[i - 1].year === p.year - 1 ? sorted[i - 1] : null;
    return { year: p.year, price: p.price, prevPrice: prev?.price ?? null, prevYear: prev?.year ?? null };
  });
  const yDomain = paddedYDomain(rows.map((r) => r.price));
  const avg = avgYearlyDrop(sorted);
  const highlighted = highlightYear !== undefined && rows.some((r) => r.year === highlightYear);

  return (
    <section aria-label={label} className="mt-5">
      {highlighted && (
        <span className="sr-only">{highlightYear} model yılı grafikte vurgulanmıştır.</span>
      )}
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="year" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
            <YAxis
              domain={yDomain} allowDataOverflow
              tickFormatter={(v: number) => `₺${Math.round(v / 1000)}B`}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={56}
            />
            <Tooltip content={<ChartTooltip />} />
            <Line
              type="monotone" dataKey="price" name={label} stroke="var(--primary)" strokeWidth={2}
              dot={(props: DotProps) => {
                const active = props.payload?.year === highlightYear;
                return (
                  <circle
                    key={props.payload?.year}
                    cx={props.cx} cy={props.cy} r={active ? 6 : 3.5}
                    fill={active ? "var(--gold)" : "var(--primary)"}
                    stroke="var(--card)" strokeWidth={active ? 2 : 1}
                  />
                );
              }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {avg && (
        <p className="mt-2 text-center text-sm text-muted-foreground">
          Ardışık yıllar arasında ortalama fark:{" "}
          <span className={"font-semibold tabular-nums " + (avg.amount < 0 ? "text-destructive" : "text-[#1F7A54]")}>
            {avg.amount < 0 ? "−" : "+"}{formatCurrency(Math.abs(Math.round(avg.amount)))} ({formatSignedPercent(avg.ratio)})
          </span>
        </p>
      )}
      {note && <p className="mt-1 text-center text-xs italic text-muted-foreground">{note}</p>}
    </section>
  );
}
