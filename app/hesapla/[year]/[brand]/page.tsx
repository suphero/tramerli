import { redirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getCatalogBrands, getBrandSummary, getBrandYearMedians } from "@/lib/catalog";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HubModelList } from "@/components/HubModelList";
import { YearSwitcher } from "@/components/YearSwitcher";
import { DepreciationChart } from "@/components/DepreciationChart";
import { JsonLd } from "@/components/JsonLd";
import { formatCurrency, formatMonthYear } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";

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
  const [brands, summary] = await Promise.all([
    getCatalogBrands(Number(year)),
    getBrandSummary(Number(year), brand),
  ]);
  const brandItem = brands.find((b) => b.slug === brand);
  if (!brandItem || !summary || summary.models.length === 0) {
    redirect(`/hesapla/${year}`);
  }

  const yearMedians = await getBrandYearMedians(brandItem.code);

  const prices = summary.models.map((m) => m.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const cheapest = summary.models.find((m) => m.price === min)!;
  const priciest = summary.models.find((m) => m.price === max)!;

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${year} ${brandItem.name} modelleri`,
    numberOfItems: summary.models.length,
    itemListElement: summary.models.map((m, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/hesapla/${year}/${brand}/${m.slug}`,
      name: `${year} ${brandItem.name} ${m.name}`,
    })),
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <JsonLd data={itemListJsonLd} />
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

      <YearSwitcher
        years={summary.years}
        current={Number(year)}
        hrefForYear={(y) => `/hesapla/${y}/${brand}`}
      />

      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {year} {brandItem.name} · TSB kasko değer aralığı
        </p>
        <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
          {formatCurrency(min)}
          <span className="mx-1.5 font-medium text-muted-foreground">—</span>
          {formatCurrency(max)}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {summary.models.length} model · en uygun:{" "}
          <span className="font-medium text-secondary-foreground">{cheapest.name}</span> · en yüksek:{" "}
          <span className="font-medium text-secondary-foreground">{priciest.name}</span> ·{" "}
          <span className="font-medium text-secondary-foreground">{formatMonthYear(summary.valid_from)} dönemi</span>
        </p>
      </div>

      <DepreciationChart
        series={yearMedians}
        label="Markanın yıllara göre medyan değeri"
        note="Model karması yıldan yıla değişir; medyan gösterge niteliğindedir."
      />

      <p className="text-[15px] leading-relaxed text-muted-foreground">
        {year} model {brandItem.name} araçlarının güncel TSB kasko değerleri aşağıda. Bir model seçip
        tramer kaydınızı girerek tramer etkili güncel piyasa değerini ve değerin aylara göre seyrini
        görebilirsiniz.
      </p>

      <section aria-label="Modeller" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Modeller — güncel değer</h2>
        <HubModelList year={Number(year)} brandSlug={brand} models={summary.models} />
      </section>

      <section aria-label="Değere göre keşfet" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Değere göre keşfet</h2>
        <ul className="flex flex-wrap gap-2">
          <li><Link href="/bul/reel-degerini-koruyan-araclar" prefetch={false} className="inline-block rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">Değerini en iyi koruyan araçlar</Link></li>
          <li><Link href="/bul/en-yuksek-degerli-araclar" prefetch={false} className="inline-block rounded-full border border-border bg-card px-3 py-1.5 text-sm text-secondary-foreground hover:border-primary">En yüksek değerli araçlar</Link></li>
        </ul>
      </section>
    </main>
  );
}
