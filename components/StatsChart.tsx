"use client";

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { formatNumber, formatPeriod } from "@/lib/format";

type Point = { period: number; value: number };

const MAX_POINTS = 36;

type ChartTooltipProps = {
  active?: boolean;
  payload?: Array<{ value?: unknown }>;
  label?: unknown;
};

function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{formatPeriod(Number(label))}</div>
      <div className="tabular-nums">{formatNumber(Number(payload[0].value))}</div>
    </div>
  );
}

/** Aylık adet serisi (son 36 ay) — sütun grafik. ValueChart'ın istatistik kardeşi. */
export function StatsChart({ series, label }: { series: Point[]; label: string }) {
  if (!series || series.length < 2) return null;
  const rows = series.slice(-MAX_POINTS);
  return (
    <section aria-label={label} className="mt-5">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="period"
              tickFormatter={(p: number) => formatPeriod(p)}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(v: number) => formatNumber(v)}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              width={64}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--muted)" }} />
            <Bar dataKey="value" name={label} fill="var(--primary)" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
