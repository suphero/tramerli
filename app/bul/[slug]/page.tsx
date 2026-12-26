import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getPreset } from "@/lib/presets";
import { BasisSwitch } from "@/components/BasisSwitch";
import { searchVehicles, getAgeRows } from "@/lib/catalog";
import type { AgeModelRowOut, AgeBrandRowOut } from "@/lib/catalog-service";
import type { AgeSort } from "@/lib/db";
import { FinderResults } from "@/components/FinderResults";
import { AgeFinderResults } from "@/components/AgeFinderResults";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { PresetShareActions } from "@/components/PresetShareActions";
import { formatPeriod } from "@/lib/format";
import { SITE_URL } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

// Live on every request: catalog data is read fresh (read-only static cache).
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const preset = getPreset(slug);
  if (!preset) return {};
  return pageMetadata({
    title: preset.title,
    description: preset.description,
    path: `/bul/${slug}`,
    ogImage: `/api/og?preset=${slug}`,
  });
}

export default async function Page({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { slug } = await params;
  const preset = getPreset(slug);
  if (!preset) notFound();

  if (preset.axis === "yas") {
    const sp = await searchParams;
    const nRaw = Array.isArray(sp.n) ? sp.n[0] : sp.n;
    const parsedN = Number(nRaw);
    const n = Number.isInteger(parsedN) && parsedN >= 1 && parsedN <= 5 ? parsedN : 1;
    const mRaw = Array.isArray(sp.m) ? sp.m[0] : sp.m;
    const m: "oran" | "tutar" = mRaw === "tutar" ? "tutar" : "oran";
    const level = preset.level ?? "model";

    const rows = await getAgeRows(level, preset.sort as AgeSort, n, m, 25, 0);

    const url = `${SITE_URL}/bul/${slug}`;
    const itemListJsonLd = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: preset.h1,
      description: preset.description,
      url,
      numberOfItems: rows.length,
      itemListElement:
        level === "model"
          ? (rows as AgeModelRowOut[]).map((r, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `${SITE_URL}/hesapla/${r.to_year}/${r.brand.slug}/${r.model.slug}`,
              name: `${r.to_year} ${r.brand.name} ${r.model.name}`,
            }))
          : (rows as AgeBrandRowOut[]).map((r, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `${SITE_URL}/hesapla/${r.max_to_year}/${r.brand.slug}`,
              name: r.brand.name,
            })),
    };

    return (
      <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
        <JsonLd data={itemListJsonLd} />
        <Breadcrumbs
          items={[
            { name: "Ana sayfa", href: "/" },
            { name: "Araç Bulucu", href: "/bul" },
            { name: preset.h1, href: `/bul/${slug}` },
          ]}
        />
        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">{preset.h1}</h1>
          <p className="text-xs text-muted-foreground">{n} yıl farkı · güncel dönem kesiti</p>
          <p className="text-[15px] leading-relaxed text-muted-foreground">{preset.intro}</p>
        {preset.crossRef && (
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            {preset.crossRef.prefix}
            <Link
              href={`/bul/${preset.crossRef.slug}`}
              prefetch={false}
              className="font-semibold text-gold-deep hover:underline"
            >
              {preset.crossRef.label}
            </Link>
            {preset.crossRef.suffix}
          </p>
        )}
        </header>

        <AgeFinderResults preset={preset} initialRows={rows} initialN={n} initialMetric={m} />

        <PresetShareActions slug={slug} title={preset.h1} />

        <p className="text-sm">
          <Link href="/bul" prefetch={false} className="font-semibold text-gold-deep hover:underline">
            ‹ Tüm listeler (Araç Bulucu)
          </Link>
        </p>
      </main>
    );
  }

  const basis = preset.basis ?? "enflasyon";
  const rows = await searchVehicles({ sort: preset.sort, basis, limit: 25, offset: 0 });

  const url = `${SITE_URL}/bul/${slug}`;
  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: preset.h1,
    description: preset.description,
    url,
    numberOfItems: rows.length,
    itemListElement: rows.map((r, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/hesapla/${r.year}/${r.brand.slug}/${r.model.slug}`,
      name: `${r.year} ${r.brand.name} ${r.model.name}`,
    })),
  };

  const window =
    rows.length > 0 && preset.axis === "reel"
      ? `${formatPeriod(rows[0].start_period)} → ${formatPeriod(rows[0].end_period)}`
      : null;

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <JsonLd data={itemListJsonLd} />
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Araç Bulucu", href: "/bul" },
          { name: preset.h1, href: `/bul/${slug}` },
        ]}
      />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{preset.h1}</h1>
        {preset.axis === "reel" && <BasisSwitch slug={slug} />}
        {window && (
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-secondary-foreground">{window}</span> · 12 aylık{" "}
            {basis === "usd" ? "USD-bazlı" : "reel"} değişim · kaynak: TSB kasko +{" "}
            {basis === "usd" ? "TCMB USD/TRY" : "TÜİK genel TÜFE"}
          </p>
        )}
        {preset.axis === "reel" && (
          <p className="text-xs italic text-muted-foreground">
            {basis === "usd"
              ? "USD değeri = TSB kasko referans değerinin her ayın TCMB USD/TRY kuruyla dolara çevrilmiş hâli; piyasa satış fiyatı değildir."
              : "Reel değer = TSB kasko referans değerinin TÜİK genel TÜFE ile düzeltilmiş hâli; piyasa satış fiyatı değildir. Tutarlar en güncel TÜFE ayının parasıyla."}
          </p>
        )}
        <p className="text-[15px] leading-relaxed text-muted-foreground">{preset.intro}</p>
        {preset.crossRef && (
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            {preset.crossRef.prefix}
            <Link
              href={`/bul/${preset.crossRef.slug}`}
              prefetch={false}
              className="font-semibold text-gold-deep hover:underline"
            >
              {preset.crossRef.label}
            </Link>
            {preset.crossRef.suffix}
          </p>
        )}
      </header>

      <FinderResults initialRows={rows} axis={preset.axis} sort={preset.sort} basis={basis} />

      <PresetShareActions slug={slug} title={preset.h1} />

      <p className="text-sm">
        <Link href="/bul" prefetch={false} className="font-semibold text-gold-deep hover:underline">
          ‹ Tüm listeler (Araç Bulucu)
        </Link>
      </p>
    </main>
  );
}
