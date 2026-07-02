import Link from "next/link";
import type { AgeModelRow, AgeBrandRow } from "@/lib/api";
import { formatCurrency, formatSignedPercent } from "@/lib/format";

// Shared right-hand column: a small year label on top, the signed drop below —
// yalnız SEÇİLİ metrik gösterilir (oran ya da tutar); negative red, positive green.
function DropCell({
  yearLabel,
  ratio,
  amount,
  metric,
}: {
  yearLabel: string;
  ratio: number;
  amount: number;
  metric: "oran" | "tutar";
}) {
  const negative = amount < 0;
  // Sıfır fark = TSB iki yıla aynı fiyatı girmiş (veri artefaktı) — sayı yerine etiket.
  if (amount === 0) {
    return (
      <span className="w-32 shrink-0 text-right tabular-nums leading-tight">
        <span className="block text-[11px] text-muted-foreground">{yearLabel}</span>
        <span className="block text-sm font-semibold text-muted-foreground">fark yok</span>
      </span>
    );
  }
  return (
    <span className="w-32 shrink-0 text-right tabular-nums leading-tight">
      <span className="block text-[11px] text-muted-foreground">{yearLabel}</span>
      <span
        className={"block text-sm font-semibold " + (negative ? "text-destructive" : "text-[#1F7A54]")}
      >
        {metric === "oran"
          ? formatSignedPercent(ratio)
          : `${negative ? "−" : "+"}${formatCurrency(Math.abs(amount))}`}
      </span>
    </span>
  );
}

const EMPTY_STATE = (
  <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
    Şu an gösterilecek sonuç yok. Lütfen daha sonra tekrar deneyin.
  </p>
);

// Pure presentational list (mirrors FinderResultList) for the "yasa göre değer
// kaybı" presets. `level` picks between model rows (one model-year pair) and
// brand rows (median across the brand's model-year pairs).
export function AgeResultList({
  rows,
  level,
  metric,
}: {
  rows: AgeModelRow[] | AgeBrandRow[];
  level: "model" | "marka";
  metric: "oran" | "tutar";
}) {
  if (rows.length === 0) return EMPTY_STATE;

  if (level === "model") {
    const modelRows = rows as AgeModelRow[];
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center gap-3 border-b border-border bg-muted px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <span className="w-6 text-center">#</span>
          <span className="flex-1">Araç</span>
          <span className="w-32 text-right">Yaşa göre kayıp</span>
        </div>
        <ol>
          {modelRows.map((r, i) => (
            <li key={`${r.to_year}-${r.brand.slug}-${r.model.slug}`}>
              <Link
                href={`/hesapla/${r.to_year}/${r.brand.slug}/${r.model.slug}`}
                prefetch={false}
                className="flex items-center gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
              >
                <span className="w-6 text-center text-sm tabular-nums text-muted-foreground">
                  {i + 1}
                </span>
                <span className="flex-1 truncate text-foreground">
                  {r.to_year} {r.brand.name} {r.model.name}
                </span>
                <DropCell
                  yearLabel={`${r.from_year} → ${r.to_year}`}
                  ratio={r.drop_ratio}
                  amount={r.drop_amount}
                  metric={metric}
                />
              </Link>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const brandRows = rows as AgeBrandRow[];
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-3 border-b border-border bg-muted px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <span className="w-6 text-center">#</span>
        <span className="flex-1">Marka</span>
        <span className="w-32 text-right">Yaşa göre kayıp (medyan)</span>
      </div>
      <ol>
        {brandRows.map((r, i) => (
          <li key={r.brand.slug}>
            <Link
              href={`/hesapla/${r.max_to_year}/${r.brand.slug}`}
              prefetch={false}
              className="flex items-center gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
            >
              <span className="w-6 text-center text-sm tabular-nums text-muted-foreground">
                {i + 1}
              </span>
              <span className="flex flex-1 items-center gap-2 truncate">
                <span className="truncate text-foreground">{r.brand.name}</span>
                <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                  {r.model_count} model
                </span>
              </span>
              <DropCell yearLabel={`${r.max_to_year}`} ratio={r.drop_ratio} amount={r.drop_amount} metric={metric} />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
