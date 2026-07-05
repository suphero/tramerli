"use client";

import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { formatDecimal1 } from "@/lib/format";

export type AgeTrendPoint = { label: string; value: number };

type TooltipProps = { active?: boolean; payload?: Array<{ value?: unknown }>; label?: unknown };

function TrendTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{String(label)}</div>
      <div className="tabular-nums">{formatDecimal1(Number(payload[0].value))} yıl</div>
    </div>
  );
}

/** Yıllara göre ortalama araç yaşı (çizgi). */
export function AgeTrendChart({ points, label }: { points: AgeTrendPoint[]; label: string }) {
  if (!points || points.length < 2) return null;
  return (
    <section aria-label={label} className="mt-5">
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} minTickGap={12} />
            <YAxis tickFormatter={(v: number) => formatDecimal1(v)} domain={["dataMin - 1", "dataMax + 1"]} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={44} />
            <Tooltip content={<TrendTooltip />} cursor={{ stroke: "var(--muted)" }} />
            <Line type="monotone" dataKey="value" name={label} stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
