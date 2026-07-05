import Link from "next/link";
import type { FinderRow } from "@/lib/catalog";
import type { Basis } from "@/lib/presets";
import { formatCurrency, formatSignedPercent } from "@/lib/format";

// Pure presentational list. Pagination ("Daha fazla göster") lives in the
// FinderResults client wrapper, which fetches more rows from the backend.
export function FinderResultList({
  rows,
  axis,
  basis = "enflasyon",
}: {
  rows: FinderRow[];
  axis: "reel" | "fiyat";
  basis?: Basis;
}) {
  const changeLabel = basis === "usd" ? "USD" : "reel";
  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        Şu an gösterilecek sonuç yok. Lütfen daha sonra tekrar deneyin.
      </p>
    );
  }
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
          <li key={`${r.year}-${r.brand.slug}-${r.model.slug}`}>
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
                    {changeLabel} {formatSignedPercent(r.real_change)}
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
    </div>
  );
}
