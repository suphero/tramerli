import { redirect, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { getVehicle, getCatalogModels, getPriceHistory, getModelYearPrices, getFxMap } from "@/lib/catalog";
import { VehicleCalculator } from "@/components/VehicleCalculator";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { YearSwitcher } from "@/components/YearSwitcher";
import { JsonLd } from "@/components/JsonLd";
import { currentYear, formatCurrency, formatMonthYear } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { SHARE_KEY, parseTramerParams, serializeTramerParams, clampTramersToVehicleYear } from "@/lib/share";
import { DEFAULT_OG_IMAGE } from "@/lib/seo";
import Link from "next/link";

// Rendered dynamically on every request — data is read live from the backend.
// The Cloudflare deploy uses a read-only static-assets cache that can't store
// ISR output, so these data pages opt out of caching entirely.
export const dynamic = "force-dynamic";

// The sibling-model list is a *sample*, not the full catalog. This page renders
// live on every request (no ISR), so the whole render happens inside the
// Cloudflare Worker CPU budget. Large brands have hundreds-to-thousands of models
// (e.g. zirai-traktor ~1300, motorsiklet ~900, mercedes ~390, ford ~200); dumping
// them all as <Link> components server-side blows the CPU limit (Error 1102
// exceededCpu, which also surfaces as a "ReadableStream locked" TypeError from the
// aborted response stream). Cap the list and send users to the brand hub — which
// is the canonical full model index — for the rest.
const MAX_SIBLING_MODELS = 18;

type Params = Promise<{ year: string; brand: string; model: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(
  { params, searchParams }: { params: Params; searchParams: SearchParams }
): Promise<Metadata> {
  const { year, brand, model } = await params;
  const sp = await searchParams;
  const v = await getVehicle(Number(year), brand, model);
  if (!v) {
    return {
      title: `${year} Güncel Piyasa Değeri | ${SITE_NAME}`,
    };
  }
  const canonicalPath = `/hesapla/${year}/${v.brand.slug}/${v.model.slug}`;
  const qs = serializeTramerParams(parseTramerParams(sp.t));
  // Fiyatlı görsel yalnızca paylaşılan linklerde: her birini çizmek 100 ms'den fazla CPU harcar.
  // Facebook bilgileri og:url'den okur; paylaşım sorgusu orada da durmalı, yoksa site görseli çıkar.
  const shareQuery = qs || (sp[SHARE_KEY] !== undefined ? `${SHARE_KEY}=1` : "");
  const ogUrl = shareQuery
    ? `/api/og?year=${year}&brand=${v.brand.slug}&model=${v.model.slug}${qs ? `&${qs}` : ""}`
    : DEFAULT_OG_IMAGE;
  return {
    title: `${year} ${v.brand.name} ${v.model.name} Kaç Para Eder? | ${SITE_NAME}`,
    description: `${year} ${v.brand.name} ${v.model.name} güncel piyasa değeri ${formatCurrency(v.current_price)}. TSB kasko bazlı, tramer etkili değeri ücretsiz hesaplayın.`,
    alternates: {
      canonical: canonicalPath, // canonical TEMİZ kalır — t taşınmaz
    },
    // Next.js merges `openGraph` wholesale rather than deep-merging with the
    // parent layout's — carry siteName/locale/type/url ourselves or they're lost.
    openGraph: {
      siteName: SITE_NAME,
      locale: "tr_TR",
      type: "website",
      url: shareQuery ? `${canonicalPath}?${shareQuery}` : canonicalPath,
      images: [{ url: ogUrl, width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", images: [ogUrl] },
  };
}

export default async function Page({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { year, brand, model } = await params;
  const sp = await searchParams;
  const v = await getVehicle(Number(year), brand, model);

  if (!v) {
    redirect(`/hesapla/${year}/${brand}`);
  }

  // og görseliyle aynı kayıt kümesi: TramerRows.toTramers zaten araç yılından
  // eski kayıtları eliyor — burada da eleyip iki taraf uyuşsun (bkz. lib/share.ts).
  const initialTramers = clampTramersToVehicleYear(parseTramerParams(sp.t), v.year);

  // Redirect to canonical slug if the requested slug differs
  if (v.brand.slug !== brand || v.model.slug !== model) {
    permanentRedirect(`/hesapla/${year}/${v.brand.slug}/${v.model.slug}`);
  }

  const [catalogModels, priceHistory, yearPrices, fxByPeriod] = await Promise.all([
    getCatalogModels(v.year, v.brand.slug),
    getPriceHistory(v.year, v.brand.slug, v.model.slug),
    getModelYearPrices(v.brand.code, v.model.code),
    getFxMap(),
  ]);

  const siblingModels = catalogModels.filter((m) => m.slug !== v.model.slug);
  // Pencere mevcut modelin ETRAFINDAN alınır, listenin başından değil: her
  // model komşularından link alır ve iç linkler tüm kataloğa dağılır (aksi
  // hâlde 19.+ sıradaki modeller yalnız hub'dan tek link alıyordu).
  const idx = catalogModels.findIndex((m) => m.slug === v.model.slug);
  const windowStart = Math.max(
    0,
    Math.min(
      (idx < 0 ? 0 : idx) - Math.floor(MAX_SIBLING_MODELS / 2),
      catalogModels.length - (MAX_SIBLING_MODELS + 1),
    ),
  );
  const shownSiblings = catalogModels
    .slice(windowStart, windowStart + MAX_SIBLING_MODELS + 1)
    .filter((m) => m.slug !== v.model.slug)
    .slice(0, MAX_SIBLING_MODELS);
  const hasMoreSiblings = siblingModels.length > shownSiblings.length;

  const canonicalPath = `/hesapla/${year}/${v.brand.slug}/${v.model.slug}`;

  const vehicleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${v.year} ${v.brand.name} ${v.model.name}`,
    description: `${v.year} ${v.brand.name} ${v.model.name} güncel piyasa değeri`,
    url: `${SITE_URL}${canonicalPath}`,
    image: `${SITE_URL}${DEFAULT_OG_IMAGE}`,
    brand: { "@type": "Brand", name: v.brand.name },
    offers: {
      "@type": "Offer",
      price: v.current_price,
      priceCurrency: "TRY",
      // schema.org'da Offer'ın `priceValidFrom` diye bir property'si yok —
      // geçerlilik başlangıcı `validFrom` ile ifade edilir (Ahrefs bunu her
      // leaf sayfada validation error olarak işaretliyordu).
      validFrom: v.price_valid_from,
      priceValidUntil: v.price_valid_to,
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}${canonicalPath}`,
    },
  };

  return (
    <main className="mx-auto w-full max-w-xl lg:max-w-4xl space-y-5 p-4 sm:p-6">
      <JsonLd data={vehicleJsonLd} />

      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: String(v.year), href: `/hesapla/${v.year}` },
          { name: v.brand.name, href: `/hesapla/${v.year}/${v.brand.slug}` },
          { name: v.model.name, href: canonicalPath },
        ]}
      />

      <header>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {v.year} {v.brand.name} {v.model.name} kaç para eder?
        </h1>
      </header>

      <YearSwitcher
        years={v.years}
        current={v.year}
        hrefForYear={(y) => `/hesapla/${y}/${v.brand.slug}/${v.model.slug}`}
      />

      <VehicleCalculator year={v.year} brand={v.brand} model={v.model}
        priceHistory={priceHistory} initialTramers={initialTramers} yearPrices={yearPrices} fxByPeriod={fxByPeriod}
        renderedYear={currentYear()} />

      {siblingModels.length > 0 && (
        <section aria-label="Aynı markada diğer modeller" className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">
            {v.year} {v.brand.name} — Diğer modeller
          </h2>
          <ul className="flex flex-wrap gap-2">
            {shownSiblings.map((m) => (
              <li key={m.slug}>
                <a
                  className="text-sm text-primary hover:underline"
                  href={`/hesapla/${v.year}/${v.brand.slug}/${m.slug}`}
                >
                  {m.name}
                </a>
              </li>
            ))}
          </ul>
          {hasMoreSiblings && (
            <p className="text-sm">
              <a
                className="font-semibold text-primary hover:underline"
                href={`/hesapla/${v.year}/${v.brand.slug}`}
              >
                {v.year} {v.brand.name} — tüm modeller ({catalogModels.length}) →
              </a>
            </p>
          )}
        </section>
      )}

      <section
        aria-label="Araç değeri hakkında"
        className="space-y-2 border-t border-border pt-5 text-muted-foreground"
      >
        <p className="text-[15px] leading-relaxed">
          {v.year} {v.brand.name} {v.model.name} için güncel TSB kasko referans değeri{" "}
          <span className="font-semibold text-foreground">{formatCurrency(v.current_price)}</span>;{" "}
          {formatMonthYear(v.price_valid_from)} dönemine aittir. Tramer kaydınızı girerek tramer
          etkisini ve değerin aylara göre seyrini görebilirsiniz.
        </p>
        <p className="text-xs">
          Kaynak: TSB Kasko Değer Listesi · {formatMonthYear(v.price_valid_from)} dönemi · güncel
        </p>
        <p className="text-sm">
          <Link
            href="/bul/reel-degerini-koruyan-araclar"
            prefetch={false}
            className="font-semibold text-gold-deep hover:underline"
          >
            Değerini en iyi koruyan araçlar →
          </Link>
        </p>
      </section>
    </main>
  );
}
