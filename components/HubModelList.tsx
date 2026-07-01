import Link from "next/link";
import type { BrandModel } from "@/lib/catalog";
import { formatCurrency } from "@/lib/format";
import { HubModelListExpander } from "@/components/HubModelList.client";

const INITIAL = 50;

function Row({ year, brandSlug, m }: { year: number; brandSlug: string; m: BrandModel }) {
  return (
    <li key={m.slug}>
      <Link
        href={`/hesapla/${year}/${brandSlug}/${m.slug}`}
        prefetch={false}
        className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
      >
        <span className="font-medium text-foreground">{m.name}</span>
        <span className="font-semibold tabular-nums text-foreground">{formatCurrency(m.price)}</span>
      </Link>
    </li>
  );
}

export function HubModelList({
  year,
  brandSlug,
  models,
}: {
  year: number;
  brandSlug: string;
  models: BrandModel[];
}) {
  const head = models.slice(0, INITIAL);
  const rest = models.slice(INITIAL);
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <ol>
        {head.map((m) => (
          <Row key={m.slug} year={year} brandSlug={brandSlug} m={m} />
        ))}
        {rest.length > 0 && <HubModelListExpander year={year} brandSlug={brandSlug} models={rest} />}
      </ol>
    </div>
  );
}
