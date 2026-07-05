"use client";

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { formatNumber } from "@/lib/format";

export type DistributionPoint = { label: string; value: number };

type TooltipProps = { active?: boolean; payload?: Array<{ value?: unknown }>; label?: unknown };

function DistTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{String(label)}</div>
      <div className="tabular-nums">{formatNumber(Number(payload[0].value))} adet</div>
    </div>
  );
}

/** Model yılına göre araç sayısı (histogram) — StatsChart'ın dağılım kardeşi. */
export function DistributionChart({ points, label }: { points: DistributionPoint[]; label: string }) {
  if (!points || points.length < 2) return null;
  return (
    <section aria-label={label} className="mt-5">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} minTickGap={12} />
            <YAxis tickFormatter={(v: number) => formatNumber(v)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={64} />
            <Tooltip content={<DistTooltip />} cursor={{ fill: "var(--muted)" }} />
            <Bar dataKey="value" name={label} fill="var(--primary)" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
