"use client";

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
  if (!history || history.length < 2) return null;

  const tramerliByPeriod = new Map((series ?? []).map((s) => [s.period, s.tramerli]));
  const hasTramerli = (series?.length ?? 0) > 0;
  const rows: Row[] = history.map((h) => ({
    period: h.period,
    tramersiz: h.price,
    tramerli: tramerliByPeriod.get(h.period),
  }));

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
              tickFormatter={(v: number) => `₺${Math.round(v / 1000)}B`}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              width={56}
            />
            <Tooltip content={<ChartTooltip />} />
            <Line type="monotone" dataKey="tramersiz" name="Tramersiz" stroke="var(--primary)" strokeWidth={2} dot={false} />
            {hasTramerli && (
              <Line type="monotone" dataKey="tramerli" name="Tramerli" stroke="var(--gold)" strokeWidth={2} dot={false} connectNulls />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Aylara göre değer</caption>
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="py-1.5 font-medium">Dönem</th>
            <th className="py-1.5 text-right font-medium">Tramersiz</th>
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
