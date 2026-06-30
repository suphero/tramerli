"use client";

import { useState } from "react";
import Link from "next/link";
import type { FinderRow } from "@/lib/catalog";
import { formatCurrency, formatSignedPercent } from "@/lib/format";

// Rows beyond this are rendered (in the DOM, so still crawlable) but visually
// collapsed until "Daha fazla göster" is clicked.
const INITIAL_VISIBLE = 10;

export function FinderResultList({
  rows,
  axis,
}: {
  rows: FinderRow[];
  axis: "reel" | "fiyat";
}) {
  const [expanded, setExpanded] = useState(false);

  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        Şu an gösterilecek sonuç yok. Lütfen daha sonra tekrar deneyin.
      </p>
    );
  }

  const hiddenCount = rows.length - INITIAL_VISIBLE;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-3 border-b border-border bg-muted px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <span className="w-6 text-center">#</span>
        <span className="flex-1">Araç</span>
        <span className="w-28 text-right">Güncel değer</span>
        {axis === "reel" && <span className="w-28 text-right">Değişim</span>}
      </div>
      <ol>
        {rows.map((r, i) => (
          <li
            key={`${r.year}-${r.brand.slug}-${r.model.slug}`}
            className={!expanded && i >= INITIAL_VISIBLE ? "hidden" : undefined}
          >
            <Link
              href={`/hesapla/${r.year}/${r.brand.slug}/${r.model.slug}`}
              prefetch={false}
              className="flex items-center gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
            >
              <span className="w-6 text-center text-sm tabular-nums text-muted-foreground">
                {i + 1}
              </span>
              <span className="flex-1 truncate text-foreground">
                {r.year} {r.brand.name} {r.model.name}
              </span>
              <span className="w-28 text-right font-medium tabular-nums text-foreground">
                {formatCurrency(r.current_price)}
              </span>
              {axis === "reel" && (
                <span className="w-28 text-right tabular-nums leading-tight">
                  <span
                    className={
                      "block text-sm font-semibold " +
                      (r.real_change < 0 ? "text-destructive" : "text-[#1F7A54]")
                    }
                  >
                    reel {formatSignedPercent(r.real_change)}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    nom {formatSignedPercent(r.nominal_change)}
                  </span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>
      {hiddenCount > 0 && !expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="block w-full border-t border-border py-3 text-center text-sm font-semibold text-gold-deep transition-colors hover:bg-muted"
        >
          Daha fazla göster ({hiddenCount})
        </button>
      )}
    </div>
  );
}
