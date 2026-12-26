"use client";

import { useState } from "react";
import Link from "next/link";
import type { CatalogItem } from "@/lib/catalog";

const INITIAL = 12;

export function BrandChips({ year, brands }: { year: number; brands: CatalogItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const hidden = brands.length - INITIAL;
  return (
    <ul className="flex flex-wrap gap-2">
      {brands.map((b, i) => (
        <li key={b.slug} className={!expanded && i >= INITIAL ? "hidden" : undefined}>
          <Link
            href={`/hesapla/${year}/${b.slug}`}
            prefetch={false}
            className="inline-block rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            {b.name}
          </Link>
        </li>
      ))}
      {hidden > 0 && !expanded && (
        <li>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-block rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold text-gold-deep transition-colors hover:bg-muted"
          >
            Tümünü gör ({hidden}) →
          </button>
        </li>
      )}
    </ul>
  );
}
