import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getCatalogBrands, getYearSummary } from "@/lib/catalog";
import { formatCurrency, formatMonthYear } from "@/lib/format";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_NAME } from "@/lib/site";

// Rendered dynamically on every request — data is read live from the backend.
// The Cloudflare deploy uses a read-only static-assets cache that can't store
// ISR output, so these data pages opt out of caching entirely.
export const dynamic = "force-dynamic";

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
  const [brands, summary] = await Promise.all([
    getCatalogBrands(Number(year)),
    getYearSummary(Number(year)),
  ]);
  if (!brands || brands.length === 0) notFound();

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: year, href: `/hesapla/${year}` },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {year} Model Araçların Güncel Piyasa Değeri
        </h1>
        <p className="text-sm text-muted-foreground">
          Marka seçerek modelleri ve güncel piyasa değerlerini görüntüleyin.
        </p>
      </header>

      {summary && (
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {year} model · TSB kasko değer aralığı
          </p>
          <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
            {formatCurrency(summary.min_price)}
            <span className="mx-1.5 font-medium text-muted-foreground">—</span>
            {formatCurrency(summary.max_price)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {summary.brand_count} marka · {summary.model_count} model ·{" "}
            <span className="font-medium text-secondary-foreground">
              {formatMonthYear(summary.valid_from)} dönemi
            </span>
          </p>
        </div>
      )}

      <p className="text-[15px] leading-relaxed text-muted-foreground">
        {year} model araçların güncel TSB kasko referans değerlerini marka bazında inceleyin. Bir
        marka seçin; modelleri ve tramer etkili güncel değerlerini saniyeler içinde görün — ücretsiz,
        kayıt yok.
      </p>

      <section aria-label="Markalar" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Markalar</h2>
        <ul className="flex flex-wrap gap-2">
          {brands.map((brand) => (
            <li key={brand.slug}>
              <Link
                href={`/hesapla/${year}/${brand.slug}`}
                prefetch={false}
                className="inline-block rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                {brand.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Değere göre keşfet" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Değere göre keşfet</h2>
        <ul className="flex flex-wrap gap-2">
          <li><Link href="/bul/reel-degerini-koruyan-araclar" prefetch={false} className="inline-block rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">Değerini en iyi koruyan araçlar</Link></li>
          <li><Link href="/bul/en-yuksek-degerli-araclar" prefetch={false} className="inline-block rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">En yüksek değerli araçlar</Link></li>
          <li><Link href="/bul/en-dusuk-degerli-araclar" prefetch={false} className="inline-block rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">En düşük değerli araçlar</Link></li>
        </ul>
      </section>
    </main>
  );
}
