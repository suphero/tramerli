"use client";

import { useState } from "react";
import { searchVehicles, type FinderRow } from "@/lib/api";
import { FinderResultList } from "@/components/FinderResultList";
import type { FinderSort, Basis } from "@/lib/presets";

// One page = one backend fetch. The detail page server-renders the first page
// (crawlable); "Daha fazla göster" fetches the next page from /catalog/search
// with an offset and appends — 25 → 50 → 75 …
const PAGE = 25;

export function FinderResults({
  initialRows,
  axis,
  sort,
  basis = "enflasyon",
}: {
  initialRows: FinderRow[];
  axis: "reel" | "fiyat";
  sort: FinderSort;
  basis?: Basis;
}) {
  const [rows, setRows] = useState<FinderRow[]>(initialRows);
  const [loading, setLoading] = useState(false);
  // A short first page means there is no next page.
  const [done, setDone] = useState(initialRows.length < PAGE);

  async function loadMore() {
    if (loading || done) return;
    setLoading(true);
    try {
      const next = await searchVehicles({ sort, basis, limit: PAGE, offset: rows.length });
      setRows((prev) => [...prev, ...next]);
      if (next.length < PAGE) setDone(true);
    } catch {
      // Keep the button so the user can retry on a transient failure.
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <FinderResultList rows={rows} axis={axis} basis={basis} />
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
