import { redirect, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { getVehicle, getCatalogModels, getPriceHistory } from "@/lib/catalog";
import { VehicleCalculator } from "@/components/VehicleCalculator";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { formatCurrency, formatPriceValidity, formatMonthYear } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import Link from "next/link";

export const dynamicParams = true;
export const revalidate = 86400;

export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ year: string; brand: string; model: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { year, brand, model } = await params;
  const v = await getVehicle(Number(year), brand, model);
  if (!v) {
    return {
      title: `${year} Güncel Piyasa Değeri | ${SITE_NAME}`,
    };
  }
  const canonicalPath = `/hesapla/${year}/${v.brand.slug}/${v.model.slug}`;
  return {
    title: `${year} ${v.brand.name} ${v.model.name} Kaç Para Eder? Güncel Tramerli Değeri | ${SITE_NAME}`,
    description: `${year} ${v.brand.name} ${v.model.name} güncel piyasa değeri ${formatCurrency(v.current_price)}. TSB kasko baz alınarak hesaplanan tramer etkili araç değeri.`,
    alternates: {
      canonical: canonicalPath,
    },
  };
}

export default async function Page({ params }: { params: Params }) {
  const { year, brand, model } = await params;
  const v = await getVehicle(Number(year), brand, model);

  if (!v) {
    redirect(`/hesapla/${year}/${brand}`);
  }

  // Redirect to canonical slug if the requested slug differs
  if (v.brand.slug !== brand || v.model.slug !== model) {
    permanentRedirect(`/hesapla/${year}/${v.brand.slug}/${v.model.slug}`);
  }

  const catalogModels = await getCatalogModels(v.year, v.brand.slug);
  const priceHistory = await getPriceHistory(v.year, v.brand.slug, v.model.slug);

  const canonicalPath = `/hesapla/${year}/${v.brand.slug}/${v.model.slug}`;

  const vehicleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${v.year} ${v.brand.name} ${v.model.name}`,
    description: `${v.year} ${v.brand.name} ${v.model.name} güncel piyasa değeri`,
    url: `${SITE_URL}${canonicalPath}`,
    offers: {
      "@type": "Offer",
      price: v.current_price,
      priceCurrency: "TRY",
      priceValidFrom: v.price_valid_from,
      priceValidUntil: v.price_valid_to,
      availability: "https://schema.org/InStock",
    },
  };

  return (
    <main className="mx-auto w-full max-w-xl space-y-5 p-4 sm:p-6">
      <JsonLd data={vehicleJsonLd} />

      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: String(v.year), href: `/hesapla/${v.year}` },
          { name: v.brand.name, href: `/hesapla/${v.year}/${v.brand.slug}` },
          { name: v.model.name, href: canonicalPath },
        ]}
      />

      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {v.year} {v.brand.name} {v.model.name} kaç para eder?
        </h1>
        <p className="text-sm text-muted-foreground">
          Güncel piyasa değeri · TSB kasko değeri ve tramer etkisi hesaba katılarak.
        </p>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          {v.year} {v.brand.name} {v.model.name} için güncel TSB kasko referans değeri{" "}
          <span className="font-semibold text-foreground">{formatCurrency(v.current_price)}</span>;{" "}
          {formatMonthYear(v.price_valid_from)} dönemine aittir. Tramer kaydınızı girerek tramer
          etkisini ve değerin aylara göre seyrini görebilirsiniz.
        </p>
        <p className="text-xs text-muted-foreground">
          Kaynak: TSB Kasko Değer Listesi · {formatMonthYear(v.price_valid_from)} dönemi · güncel
        </p>
      </header>

      <section className="rounded-xl border border-border bg-card p-4 space-y-1">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          Güncel piyasa değeri
        </p>
        <p className="text-4xl font-bold text-foreground tracking-tight">
          {formatCurrency(v.current_price)}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatPriceValidity(v.price_valid_from, v.price_valid_to)}
        </p>
      </section>

      <Link
        href="/hesapla"
        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        Başka bir araç hesapla →
      </Link>

      <VehicleCalculator year={v.year} brand={v.brand} model={v.model} priceHistory={priceHistory} />

      {v.years && v.years.length > 1 && (
        <section aria-label="Diğer model yılları" className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">Diğer model yılları</h2>
          <ul className="flex flex-wrap gap-2">
            {v.years
              .filter((y) => y !== v.year)
              .map((y) => (
                <li key={y}>
                  <Link
                    href={`/hesapla/${y}/${v.brand.slug}/${v.model.slug}`}
                    className="text-sm text-primary hover:underline"
                  >
                    {y}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      )}

      {catalogModels && catalogModels.length > 1 && (
        <section aria-label="Aynı markada diğer modeller" className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">
            {v.year} {v.brand.name} — Diğer modeller
          </h2>
          <ul className="flex flex-wrap gap-2">
            {catalogModels
              .filter((m) => m.slug !== v.model.slug)
              .map((m) => (
                <li key={m.slug}>
                  <Link
                    href={`/hesapla/${v.year}/${v.brand.slug}/${m.slug}`}
                    className="text-sm text-primary hover:underline"
                  >
                    {m.name}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      )}
    </main>
  );
}
