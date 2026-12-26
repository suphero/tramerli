import Link from "next/link";
import { getCatalogYears, getCatalogBrands, type CatalogItem } from "@/lib/catalog";
import { BrandChips } from "./BrowseByYear.client";

export async function BrowseByYear() {
  const years = await getCatalogYears().catch(() => []);
  if (years.length === 0) return null;
  const latest = Math.max(...years);
  const brands = await getCatalogBrands(latest).catch(() => []);

  return (
    <section aria-label="Yıla göz at" className="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6">
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Yıla göz at</h2>
        <ul className="flex flex-wrap gap-2">
          {years
            .slice()
            .sort((a, b) => b - a)
            .map((y) => (
              <li key={y}>
                <Link
                  href={`/hesapla/${y}`}
                  prefetch={false}
                  className="inline-block rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  {y}
                </Link>
              </li>
            ))}
        </ul>
      </div>
      {brands.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">Markalar</h2>
          <BrandChips year={latest} brands={brands} />
        </div>
      )}
    </section>
  );
}

export { BrandChips } from "./BrowseByYear.client";
export type { CatalogItem };
