"use client";
import { useState } from "react";
import Link from "next/link";
import type { BrandModel } from "@/lib/catalog";
import { formatCurrency } from "@/lib/format";

export function HubModelListExpander({
  year,
  brandSlug,
  models,
}: {
  year: number;
  brandSlug: string;
  models: BrandModel[];
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <li className="border-b border-border last:border-b-0">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full px-4 py-3 text-left text-sm font-medium text-primary hover:bg-muted"
        >
          {models.length} modeli daha göster — Tümünü göster
        </button>
      </li>
    );
  }
  return (
    <>
      {models.map((m) => (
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
      ))}
    </>
  );
}
