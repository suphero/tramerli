import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ProvinceSection } from "@/components/ProvinceSection";
import { SITE_NAME, SITE_URL } from "@/lib/site";

// D1'den canlı okunur (il kesiti cached 6s) — bkz. CLAUDE.md rendering modeli.
export const dynamic = "force-dynamic";

const TITLE = "İllere Göre İkinci El Araç Devir İstatistikleri | Tramerli";
const DESCRIPTION =
  "81 ilin aylık ikinci el araç devir (el değiştirme) sayıları — Türkiye haritası, il araması ve sıralanabilir tablo. TÜİK verisiyle aylık güncellenir.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/istatistikler/illere-gore-devir` },
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: SITE_NAME, locale: "tr_TR", type: "website" },
};

export default async function Page() {
  // Async server bileşeni JSX'e gömme (bkz. [slug] sayfasındaki not) — doğrudan await.
  const provinceSection = await ProvinceSection();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "İllere göre aylık ikinci el araç devir sayıları",
    description: DESCRIPTION,
    creator: { "@type": "Organization", name: "Türkiye İstatistik Kurumu (TÜİK)" },
    publisher: { "@type": "Organization", name: SITE_NAME },
    spatialCoverage: { "@type": "Place", name: "Türkiye (81 il)" },
    isAccessibleForFree: true,
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-4 sm:p-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Piyasa", href: "/bul" },
          { name: "İllere göre devir", href: "/istatistikler/illere-gore-devir" },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          İllere göre ikinci el araç devir istatistikleri
        </h1>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          81 ilin aylık devir sayıları ve bir önceki aya göre değişimi. Haritadan bir ile dokunun
          ya da tablodan seçin; her ilin kendi sayfasında aylık seri ve Türkiye payı var.
        </p>
      </header>

      {provinceSection ?? (
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Veri hazırlanıyor — TÜİK il serileri kısa süre içinde burada olacak.
        </div>
      )}

      <section className="space-y-1 border-t border-border pt-5 text-sm">
        <p>
          <Link href="/istatistikler/ikinci-el-devir" className="font-semibold text-primary hover:underline">
            Türkiye toplamı: ikinci el devir istatistikleri →
          </Link>
        </p>
        <p>
          <Link href="/bul" className="font-semibold text-gold-deep hover:underline">
            Araç piyasası ve listeler →
          </Link>
        </p>
      </section>
    </main>
  );
}
