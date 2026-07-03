import { redirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getCatalogBrands, getBrandSummary, getBrandYearMedians } from "@/lib/catalog";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HubModelList, HubPagination } from "@/components/HubModelList";
import { YearSwitcher } from "@/components/YearSwitcher";
import { DepreciationChart } from "@/components/DepreciationChart";
import { JsonLd } from "@/components/JsonLd";
import { formatCurrency, formatMonthYear } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

// Rendered dynamically on every request — data is read live from the backend.
// The Cloudflare deploy uses a read-only static-assets cache that can't store
// ISR output, so these data pages opt out of caching entirely.
export const dynamic = "force-dynamic";

// 200 model/sayfa: en büyük marka (~1300 model) 7 sayfada biter; tek sayfanın
// render'ı Worker CPU bütçesinin ve makul HTML boyutunun içinde kalır. Her
// model düz <a> ile ilk HTML'de linklendiği için crawler tüm kataloğu sayfa
// sayfa gezebilir (Ahrefs orphan düzeltmesi).
const PAGE_SIZE = 200;

type Params = Promise<{ year: string; brand: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function parsePageParam(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(n) && n > 1 ? n : 1;
}

export async function generateMetadata(
  { params, searchParams }: { params: Params; searchParams: SearchParams }
): Promise<Metadata> {
  const { year, brand } = await params;
  const sayfa = parsePageParam((await searchParams).sayfa);
  const brands = await getCatalogBrands(Number(year));
  const brandItem = brands.find((b) => b.slug === brand);
  const brandName = brandItem?.name ?? brand.toUpperCase();
  const basePath = `/hesapla/${year}/${brand}`;
  // Sayfa 2+ kendi ?sayfa= URL'ine self-canonical verir (Google'ın önerisi:
  // sayfalı listelerde page-2'yi page-1'e canonical'lamak yanlış) ve başlık
  // "— Sayfa N" ekiyle ayrışır ki sayfalar duplicate-title saymasın.
  return pageMetadata({
    title: `${year} ${brandName} Modelleri ve Güncel Piyasa Değerleri${sayfa > 1 ? ` — Sayfa ${sayfa}` : ""} | ${SITE_NAME}`,
    description: `${year} model ${brandName} araçlarının güncel piyasa değerlerini inceleyin. TSB kasko baz değeri ve tramer etkisi hesaba katılmıştır.`,
    path: sayfa > 1 ? `${basePath}?sayfa=${sayfa}` : basePath,
  });
}

export default async function Page(
  { params, searchParams }: { params: Params; searchParams: SearchParams }
) {
  const { year, brand } = await params;
  const sayfa = parsePageParam((await searchParams).sayfa);
  const [brands, summary] = await Promise.all([
    getCatalogBrands(Number(year)),
    getBrandSummary(Number(year), brand),
  ]);
  const brandItem = brands.find((b) => b.slug === brand);
  if (!brandItem || !summary || summary.models.length === 0) {
    redirect(`/hesapla/${year}`);
  }

  const basePath = `/hesapla/${year}/${brand}`;
  const totalPages = Math.max(1, Math.ceil(summary.models.length / PAGE_SIZE));
  if (sayfa > totalPages) {
    redirect(basePath);
  }
  const offset = (sayfa - 1) * PAGE_SIZE;
  const pageModels = summary.models.slice(offset, offset + PAGE_SIZE);

  const yearMedians = await getBrandYearMedians(brandItem.code);

  const prices = summary.models.map((m) => m.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const cheapest = summary.models.find((m) => m.price === min)!;
  const priciest = summary.models.find((m) => m.price === max)!;

  // JSON-LD, HTML'de görünen dilimle hizalı kalır: mutlak pozisyonlar + toplam
  // adet. (Eski hali 1300 modelin tamamını gömüyordu — zirai traktör hub'ı tek
  // başına ~686 KB HTML'e şişmişti; Ahrefs "Slow page" bulgusunun ana nedeni.)
  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${year} ${brandItem.name} modelleri`,
    numberOfItems: summary.models.length,
    itemListElement: pageModels.map((m, i) => ({
      "@type": "ListItem",
      position: offset + i + 1,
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
        <h2 className="text-sm font-semibold text-foreground">
          Modeller — güncel değer
          {totalPages > 1 && (
            <span className="ml-1.5 font-normal text-muted-foreground">
              ({offset + 1}–{offset + pageModels.length} / {summary.models.length})
            </span>
          )}
        </h2>
        <HubModelList year={Number(year)} brandSlug={brand} models={pageModels} />
        <HubPagination basePath={basePath} current={sayfa} total={totalPages} />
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
