import Link from "next/link";
import type { BrandModel } from "@/lib/catalog";
import { formatCurrency } from "@/lib/format";

export function HubModelList({
  year,
  brandSlug,
  models,
}: {
  year: number;
  brandSlug: string;
  models: BrandModel[];
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <ol>
        {models.map((m) => (
          <li key={m.slug}>
            <Link
              href={`/hesapla/${year}/${brandSlug}/${m.slug}`}
              prefetch={false}
              className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
            >
              <span className="font-medium text-foreground">{m.name}</span>
              <span className="font-semibold tabular-nums text-foreground">
                {formatCurrency(m.price)}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
