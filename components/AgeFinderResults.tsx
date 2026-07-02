"use client";

import { useState } from "react";
import { searchAge, type AgeModelRow, type AgeBrandRow } from "@/lib/api";
import { AgeResultList } from "@/components/AgeResultList";
import type { FinderPreset } from "@/lib/presets";

// Same page-size + hard cap as the reel/fiyat FinderResults, plus the age
// family's finite total ceiling (spec Plan 2 §Sayfalama).
const PAGE = 25;
const MAX_ROWS = 500;
const N_OPTIONS = [1, 2, 3, 4, 5] as const;

type Metric = "oran" | "tutar";
type Row = AgeModelRow | AgeBrandRow;

function buildUrl(slug: string, n: number, m: Metric): string {
  const qs = new URLSearchParams();
  if (n !== 1) qs.set("n", String(n));
  if (m !== "oran") qs.set("m", m);
  const search = qs.toString();
  return `/bul/${slug}${search ? `?${search}` : ""}`;
}

export function AgeFinderResults({
  preset,
  initialRows,
  initialN,
  initialMetric,
}: {
  preset: FinderPreset;
  initialRows: AgeModelRow[] | AgeBrandRow[];
  initialN: number;
  initialMetric: Metric;
}) {
  const level = preset.level ?? "model";
  const [rows, setRows] = useState<Row[]>(initialRows);
  const [n, setN] = useState(initialN);
  const [metric, setMetric] = useState<Metric>(initialMetric);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(initialRows.length < PAGE || initialRows.length >= MAX_ROWS);

  // Metrik/N değişince liste sıfırdan çekilir; sayfalama da sıfırlanır.
  async function reload(nextN: number, nextMetric: Metric) {
    if (loading) return;
    setLoading(true);
    try {
      const next = await searchAge({
        sort: preset.sort,
        l: level,
        n: nextN,
        m: nextMetric,
        limit: PAGE,
        offset: 0,
      });
      setRows(next);
      setDone(next.length < PAGE);
      setN(nextN);
      setMetric(nextMetric);
      window.history.replaceState(null, "", buildUrl(preset.slug, nextN, nextMetric));
    } catch {
      // Keep the prior list/state so the user can retry via another switch tap.
    } finally {
      setLoading(false);
    }
  }

  async function loadMore() {
    if (loading || done) return;
    setLoading(true);
    try {
      const next = await searchAge({
        sort: preset.sort,
        l: level,
        n,
        m: metric,
        limit: PAGE,
        offset: rows.length,
      });
      setRows((prev) => [...prev, ...next]);
      if (next.length < PAGE || rows.length + next.length >= MAX_ROWS) setDone(true);
    } catch {
      // Keep the button so the user can retry on a transient failure.
    } finally {
      setLoading(false);
    }
  }

  const segBtn = (active: boolean) =>
    "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors " +
    (active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-secondary/60");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1">
          <button
            type="button"
            aria-pressed={metric === "oran"}
            className={segBtn(metric === "oran")}
            disabled={loading}
            onClick={() => reload(n, "oran")}
          >
            Oran
          </button>
          <button
            type="button"
            aria-pressed={metric === "tutar"}
            className={segBtn(metric === "tutar")}
            disabled={loading}
            onClick={() => reload(n, "tutar")}
          >
            Tutar
          </button>
        </div>
        <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1">
          {N_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              aria-pressed={n === opt}
              className={segBtn(n === opt)}
              disabled={loading}
              onClick={() => reload(opt, metric)}
            >
              {opt} yıl
            </button>
          ))}
        </div>
      </div>

      <AgeResultList rows={rows as AgeModelRow[] | AgeBrandRow[]} level={level} metric={metric} />

      {!done && (
        <button
          type="button"
          onClick={loadMore}
          disabled={loading}
          className="block w-full rounded-xl border border-border bg-card py-3 text-center text-sm font-semibold text-gold-deep transition-colors hover:bg-muted disabled:opacity-60"
        >
          {loading ? "Yükleniyor…" : "Daha fazla göster"}
        </button>
      )}
    </div>
  );
}
