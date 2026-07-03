import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getProvinceSeries, getStatsSeries } from "@/lib/catalog";
import { provinceBySlug } from "@/lib/provinces";
import { summarizeStats } from "@/lib/stats";
import { StatsChart } from "@/components/StatsChart";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { formatNumber, formatPercent, formatSignedPercent, formatPeriod } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";

// Veri canlı D1'den okunur (81 il × aylık TÜİK güncellemesi) — hub'la aynı model.
export const dynamic = "force-dynamic";

type Params = Promise<{ il: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { il } = await params;
  const province = provinceBySlug.get(il);
  if (!province) return {};
  const title = `${province.name} İkinci El Araç Devir İstatistikleri | ${SITE_NAME}`;
  const description =
    `${province.name} ilinde her ay el değiştiren (devri yapılan) araç sayıları — TÜİK Motorlu ` +
    `Kara Taşıtları verisiyle. ${province.name} ikinci el araç pazarının aylık nabzı ve Türkiye ` +
    `genelindeki payı.`;
  return {
    title,
    description,
    alternates: { canonical: `/istatistikler/ikinci-el-devir/${il}` },
    // Next merge openGraph'ı bütün değiştirir — kalıtım alanları elle taşınır.
    openGraph: {
      siteName: SITE_NAME,
      locale: "tr_TR",
      type: "website",
      url: `/istatistikler/ikinci-el-devir/${il}`,
    },
  };
}

export default async function Page({ params }: { params: Params }) {
  const { il } = await params;
  const province = provinceBySlug.get(il);
  if (!province) notFound();

  // D1 hatası boş-veri durumuna düşer — sayfa 500 vermez (hub'la aynı desen).
  const [series, kayitSeries, parkSeries, trSeries] = await Promise.all([
    getProvinceSeries(province.code).catch(() => []),
    getProvinceSeries(province.code, "kayit").catch(() => []),
    getProvinceSeries(province.code, "park").catch(() => []),
    getStatsSeries("devir").catch(() => []),
  ]);
  const { latest, mom, yoy } = summarizeStats(series);
  // Pay AYNI dönemin TR değerine bölünür — province_stats ve vehicle_stats ayrı
  // yazıldığından son dönemleri ayrışabilir; eşleşen dönem yoksa satır gizlenir.
  const trMatch = latest ? trSeries.find((p) => p.period === latest.period) : undefined;
  const share = latest && trMatch && trMatch.value > 0 ? latest.value / trMatch.value : null;

  // Kayıt & park bağlam kutusu (Plan B, Task 4): kayıt kendi son değerinden okunur — devirle
  // dönem eşitliği şart değil (dönemler ayrışırsa dürüstlük için satıra ek damga eklenir).
  // Park satırı ise yalnız devirle AYNI dönemdeyse gösterilir — pay satırıyla aynı disiplin.
  const { latest: kayitSon, mom: kayitMom } = summarizeStats(kayitSeries);
  const { latest: parkSon } = summarizeStats(parkSeries);
  const showKayitRow = kayitSon !== null;
  const showParkRow = !!(parkSon && latest && parkSon.period === latest.period && parkSon.value > 0);

  const h1 = `${province.name} ikinci el araç devir istatistikleri`;

  const datasetJsonLd = latest && {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: h1,
    description: `${province.name} ilinde aylık ikinci el araç devir (el değiştirme) sayıları.`,
    url: `${SITE_URL}/istatistikler/ikinci-el-devir/${il}`,
    creator: { "@type": "Organization", name: "Türkiye İstatistik Kurumu (TÜİK)" },
    publisher: { "@type": "Organization", name: SITE_NAME },
    temporalCoverage: `${String(series[0].period).slice(0, 4)}-${String(series[0].period).slice(4)}/${String(latest.period).slice(0, 4)}-${String(latest.period).slice(4)}`,
    spatialCoverage: { "@type": "Place", name: province.name },
    // Sayfa herkese açık, ücretsiz görüntülenir — lisansı iddia edemeyiz
    // (TÜİK'in lisans koşullarını doğrulamadan `license` alanı EKLENMEZ).
    isAccessibleForFree: true,
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      {datasetJsonLd && <JsonLd data={datasetJsonLd} />}
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Piyasa", href: "/bul" },
          { name: "İkinci el devir", href: "/istatistikler/ikinci-el-devir" },
          { name: province.name, href: `/istatistikler/ikinci-el-devir/${il}` },
        ]}
      />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{h1}</h1>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          {province.name} ilinde noter üzerinden el değiştiren (devri yapılan) taşıt sayıları — TÜİK&apos;in
          Motorlu Kara Taşıtları bülteninden gelir ve aylık güncellenir.
        </p>
      </header>

      {latest ? (
        <>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {formatPeriod(latest.period)}
            </p>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
              {formatNumber(latest.value)}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {mom !== null && (
                <span className={mom < 0 ? "text-destructive" : "text-[#1F7A54]"}>
                  önceki aya göre {formatSignedPercent(mom)}
                </span>
              )}
              {yoy !== null && (
                <span className={yoy < 0 ? "text-destructive" : "text-[#1F7A54]"}>
                  geçen yılın aynı ayına göre {formatSignedPercent(yoy)}
                </span>
              )}
            </div>
          </div>

          <StatsChart series={series} label={h1} />

          {share !== null && (
            <p className="text-sm text-foreground">
              Türkiye toplamındaki payı: <strong className="tabular-nums">{formatPercent(share)}</strong>
            </p>
          )}

          {(showKayitRow || showParkRow) && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-1.5 text-sm text-foreground">
              {kayitSon && (
                <p>
                  Bu ay {province.name}&apos;de trafiğe {formatNumber(kayitSon.value)} yeni araç kaydoldu.
                  {kayitMom !== null && ` (önceki aya göre ${formatSignedPercent(kayitMom)})`}
                  {kayitSon.period !== latest.period && ` (${formatPeriod(kayitSon.period)})`}
                </p>
              )}
              {showParkRow && parkSon && (
                <p>
                  Park büyüklüğü: {formatNumber(parkSon.value)} taşıt — bu ay parkın{" "}
                  {formatPercent(latest.value / parkSon.value)}&apos;i el değiştirdi.
                </p>
              )}
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            Kaynak: TÜİK, Motorlu Kara Taşıtları · {formatPeriod(latest.period)}
          </p>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Veri hazırlanıyor — TÜİK serisi kısa süre içinde burada olacak.
        </div>
      )}

      <section className="space-y-1 border-t border-border pt-5 text-sm">
        <p>
          <Link
            href="/istatistikler/illere-gore-devir"
            className="font-semibold text-primary hover:underline"
          >
            ← Tüm illere göre devir
          </Link>
        </p>
        <p className="text-muted-foreground">
          Türkiye genelindeki araç piyasasını ve diğer listeleri keşfedin:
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
