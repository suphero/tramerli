"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import type { MonthPrice, MonthValue } from "@/lib/api";
import { formatCurrency, formatMonthYear } from "@/lib/format";

type Row = { period: string; tramersiz: number; tramerli?: number };

/**
 * Computes a zoomed, nicely-rounded Y-axis domain for the value lines.
 *
 * Recharts defaults a numeric Y axis to `[0, dataMax]`. For an expensive car
 * (worth millions, varying only a few percent month to month) that makes the
 * trend line look perfectly flat near the top of the chart. We instead zoom the
 * axis to the data: pad is derived from the *range* (not the absolute value), so
 * small variation is amplified, and the bounds are snapped to a "nice" step so
 * the lowest value sits just above the bottom while tick labels stay round.
 * Paired with `allowDataOverflow` on the axis so Recharts respects these bounds.
 */
function niceYDomain(values: number[]): [number, number] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  // Fall back to a relative band when every value is identical (range === 0).
  const range = max - min || Math.abs(max) || 1;

  // Pick a "nice" step (1/2/5 × 10ⁿ) targeting ~4 ticks across the padded range.
  const rawStep = range / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  const niceMultiplier = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = niceMultiplier * magnitude;

  const pad = range * 0.05;
  const lo = Math.max(0, Math.floor((min - pad) / step) * step);
  const hi = Math.ceil((max + pad) / step) * step;
  return [lo, hi];
}

type ChartTooltipProps = {
  active?: boolean;
  payload?: Array<{ dataKey?: unknown; color?: string; name?: unknown; value?: unknown }>;
  label?: unknown;
};

export function ValueChart({
  history,
  series,
}: {
  history: MonthPrice[];
  series?: MonthValue[];
}) {
  const [showTable, setShowTable] = useState(false);
  if (!history || history.length < 2) return null;

  const tramerliByPeriod = new Map((series ?? []).map((s) => [s.period, s.tramerli]));
  // Tramerli çizgi/sütun yalnızca tramer değeri gerçekten düşürdüğünde gösterilir.
  // Tramer girilmemişse backend tramerli===tramersiz döndürebilir; o durumda tek
  // çizgi ("Piyasa Değeri") kalsın, iki üst üste çizgi görünmesin.
  const hasTramerli = (series ?? []).some((s) => s.tramerli !== s.tramersiz);
  const rows: Row[] = history.map((h) => ({
    period: h.period,
    tramersiz: h.price,
    tramerli: tramerliByPeriod.get(h.period),
  }));

  const values = rows.flatMap((r) => [r.tramersiz, r.tramerli]).filter((v): v is number => v != null);
  const yDomain = niceYDomain(values);

  return (
    <section aria-label="Değer-zaman grafiği" className="mt-5">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="period"
              tickFormatter={(p: string) => formatMonthYear(p)}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              minTickGap={24}
            />
            <YAxis
              domain={yDomain}
              allowDataOverflow
              tickFormatter={(v: number) => `₺${Math.round(v / 1000)}B`}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              width={56}
            />
            <Tooltip content={<ChartTooltip />} />
            <Line type="monotone" dataKey="tramersiz" name="Piyasa Değeri" stroke="var(--primary)" strokeWidth={2} dot={false} />
            {hasTramerli && (
              <Line type="monotone" dataKey="tramerli" name="Tramerli" stroke="var(--gold)" strokeWidth={2} dot={false} connectNulls />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 flex justify-center">
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          aria-expanded={showTable}
          aria-controls="value-chart-detail"
          className="rounded-full border border-border bg-card px-5 py-2 text-sm font-semibold text-primary shadow-sm transition-colors hover:bg-secondary/60"
        >
          {showTable ? "Detayı gizle" : "Detay göster"}
        </button>
      </div>

      {showTable && (
        <table id="value-chart-detail" className="mt-3 w-full text-sm">
          <caption className="sr-only">Aylara göre değer</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-1.5 font-medium">Dönem</th>
              <th className="py-1.5 text-right font-medium">Piyasa Değeri</th>
              {hasTramerli && <th className="py-1.5 text-right font-medium">Tramerli</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.period} className="border-b border-border/60">
                <td className="py-1.5 text-muted-foreground">{formatMonthYear(r.period)}</td>
                <td className="py-1.5 text-right tabular-nums">{formatCurrency(r.tramersiz)}</td>
                {hasTramerli && (
                  <td className="py-1.5 text-right tabular-nums text-gold-deep">
                    {r.tramerli != null ? formatCurrency(r.tramerli) : "—"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{formatMonthYear(String(label))}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex justify-between gap-3">
          <span style={{ color: p.color }}>{String(p.name)}</span>
          <span className="tabular-nums">{formatCurrency(Number(p.value))}</span>
        </div>
      ))}
    </div>
  );
}
