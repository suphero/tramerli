import { redirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getCatalogBrands, getCatalogModels } from "@/lib/catalog";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_NAME } from "@/lib/site";

// Rendered dynamically on every request — data is read live from the backend.
// The Cloudflare deploy uses a read-only static-assets cache that can't store
// ISR output, so these data pages opt out of caching entirely.
export const dynamic = "force-dynamic";

type Params = Promise<{ year: string; brand: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { year, brand } = await params;
  const brands = await getCatalogBrands(Number(year));
  const brandItem = brands.find((b) => b.slug === brand);
  const brandName = brandItem?.name ?? brand.toUpperCase();
  const canonicalPath = `/hesapla/${year}/${brand}`;
  return {
    title: `${year} ${brandName} Modelleri ve Güncel Piyasa Değerleri | ${SITE_NAME}`,
    description: `${year} model ${brandName} araçlarının güncel piyasa değerlerini inceleyin. TSB kasko baz değeri ve tramer etkisi hesaba katılmıştır.`,
    alternates: {
      canonical: canonicalPath,
    },
  };
}

export default async function Page({ params }: { params: Params }) {
  const { year, brand } = await params;

  const [brands, models] = await Promise.all([
    getCatalogBrands(Number(year)),
    getCatalogModels(Number(year), brand),
  ]);

  if (!models || models.length === 0) {
    redirect(`/hesapla/${year}`);
  }

  const brandItem = brands.find((b) => b.slug === brand);
  if (!brandItem) {
    redirect(`/hesapla/${year}`);
  }

  return (
    <main className="mx-auto w-full max-w-xl space-y-5 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: year, href: `/hesapla/${year}` },
          { name: brandItem.name, href: `/hesapla/${year}/${brand}` },
        ]}
      />

      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {year} {brandItem.name} Modelleri ve Güncel Piyasa Değerleri
        </h1>
        <p className="text-sm text-muted-foreground">
          Model seçerek güncel piyasa değerini ve tramer etkisini hesaplayın.
        </p>
      </header>

      <section aria-label="Modeller">
        <ul className="flex flex-wrap gap-2">
          {models.map((model) => (
            <li key={model.slug}>
              <Link
                href={`/hesapla/${year}/${brand}/${model.slug}`}
                prefetch={false}
                className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary hover:bg-accent hover:text-accent-foreground transition-colors"
              >
                {model.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
