import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getCatalogBrands } from "@/lib/catalog";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_URL, SITE_NAME } from "@/lib/site";

// Pages are ISR: generated on first request, then revalidated daily.
// generateStaticParams returns [] so the build never fetches the API;
// dynamicParams = true allows all year paths to be served at runtime.
export const revalidate = 86400;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ year: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { year } = await params;
  const canonicalPath = `/hesapla/${year}`;
  return {
    title: `${year} Model Araçların Güncel Piyasa Değeri | ${SITE_NAME}`,
    description: `${year} model araçların güncel piyasa değerlerini marka bazında inceleyin. TSB kasko baz değeri ve tramer etkisi hesaba katılmıştır.`,
    alternates: {
      canonical: canonicalPath,
    },
  };
}

export default async function Page({ params }: { params: Params }) {
  const { year } = await params;
  const brands = await getCatalogBrands(Number(year));

  if (!brands || brands.length === 0) {
    notFound();
  }

  return (
    <main className="mx-auto w-full max-w-xl space-y-5 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: year, href: `/hesapla/${year}` },
        ]}
      />

      <header className="space-y-1">
        <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">
          {year} Model Araçların Güncel Piyasa Değeri
        </h1>
        <p className="text-sm text-muted-foreground">
          Marka seçerek modelleri ve güncel piyasa değerlerini görüntüleyin.
        </p>
      </header>

      <section aria-label="Markalar">
        <ul className="flex flex-wrap gap-2">
          {brands.map((brand) => (
            <li key={brand.slug}>
              <Link
                href={`/hesapla/${year}/${brand.slug}`}
                className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary hover:bg-accent hover:text-accent-foreground transition-colors"
              >
                {brand.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
