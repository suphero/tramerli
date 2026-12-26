import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { DistributionChart } from "@/components/DistributionChart";
import { AgeTrendChart } from "@/components/AgeTrendChart";
import { getModelYearStats } from "@/lib/catalog";
import { summarizeModelYearAge, summarizeAgeByVehicleType } from "@/lib/model-year-stats";
import { formatNumber, formatDecimal1 } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

// Veri canlı D1'den (yıllık TÜİK güncellemesi cron'la düşer).
export const dynamic = "force-dynamic";

const PATH = "/istatistikler/ortalama-arac-yasi";
const H1 = "Türkiye'de ortalama araç yaşı ve model yılı dağılımı";
const TITLE = "Türkiye'de Ortalama Araç Yaşı — Model Yılı Dağılımı (TÜİK) | Tramerli";
const DESCRIPTION =
  "Türkiye'de trafiğe kayıtlı otomobil ve tüm taşıtların ortalama yaşı, model yılına göre park " +
  "dağılımı ve yıllara göre yaşlanma trendi — TÜİK Motorlu Kara Taşıtları verisiyle, ücretsiz.";

export const metadata: Metadata = pageMetadata({ title: TITLE, description: DESCRIPTION, path: PATH });

export default async function Page() {
  const rows = await getModelYearStats().catch(() => []);
  const car = summarizeModelYearAge(rows, "otomobil");
  const all = car ? summarizeModelYearAge(rows, "toplam") : null;
  const byType = car ? summarizeAgeByVehicleType(rows, car.latestPeriod) : [];

  const datasetJsonLd = car && {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: H1,
    description: DESCRIPTION,
    url: `${SITE_URL}${PATH}`,
    creator: { "@type": "Organization", name: "Türkiye İstatistik Kurumu (TÜİK)" },
    publisher: { "@type": "Organization", name: SITE_NAME },
    temporalCoverage: `${car.ageTrend[0]?.period ?? car.latestPeriod}/${car.latestPeriod}`,
    isAccessibleForFree: true,
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      {datasetJsonLd && <JsonLd data={datasetJsonLd} />}
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Piyasa", href: "/bul" },
          { name: "Ortalama araç yaşı", href: PATH },
        ]}
      />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{H1}</h1>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          Ortalama araç yaşı, trafiğe kayıtlı taşıtların model yıllarından hesaplanır. Rakamlar
          TÜİK&apos;in Motorlu Kara Taşıtları verisinden gelir ve yıllık güncellenir.
        </p>
      </header>

      {car ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Otomobilin ortalama yaşı · {car.latestPeriod}
              </p>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
                {formatDecimal1(car.averageAge)} yıl
              </p>
              {car.yoyAgeDelta !== null && (
                formatDecimal1(Math.abs(car.yoyAgeDelta)) === "0,0" ? (
                  <p className="mt-1.5 text-sm text-muted-foreground">önceki yıla göre yaklaşık sabit</p>
                ) : (
                  <p className={"mt-1.5 text-sm " + (car.yoyAgeDelta > 0 ? "text-destructive" : "text-[#1F7A54]")}>
                    bir önceki yıla göre {car.yoyAgeDelta > 0 ? "+" : "−"}
                    {formatDecimal1(Math.abs(car.yoyAgeDelta))} yıl
                  </p>
                )
              )}
              <p className="mt-1 text-xs text-muted-foreground">Medyan yaş: {formatDecimal1(car.medianAge)} yıl</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Trafikteki otomobil parkı · {car.latestPeriod}
              </p>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
                {car.totalPark !== null ? formatNumber(car.totalPark) : "—"}
              </p>
              {all && (
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Tüm motorlu taşıtlar: ortalama {formatDecimal1(all.averageAge)} yıl
                </p>
              )}
            </div>
          </div>

          <section aria-labelledby="dagilim" className="space-y-2">
            <h2 id="dagilim" className="text-lg font-semibold text-foreground">Model yılına göre otomobil parkı</h2>
            <DistributionChart
              points={car.distribution.map((d) => ({ label: d.label, value: d.value }))}
              label="Model yılına göre otomobil sayısı"
            />
            <p className="text-xs text-muted-foreground">
              En eski dilim (&quot;1983 ve öncesi&quot;) TÜİK tarafından tek grup olarak
              yayımlanır; ortalama/medyan yaş hesabında model yılı 1983 kabul edilmiştir
              (gerçek yaş biraz daha yüksek olabilir).
            </p>
          </section>

          <section aria-labelledby="trend" className="space-y-2">
            <h2 id="trend" className="text-lg font-semibold text-foreground">Ortalama otomobil yaşı, yıllara göre</h2>
            <AgeTrendChart
              points={car.ageTrend.map((t) => ({ label: String(t.period), value: t.averageAge }))}
              label="Yıllara göre ortalama otomobil yaşı"
            />
          </section>

          {byType.length > 0 && (
            <section aria-labelledby="turler" className="space-y-2">
              <h2 id="turler" className="text-lg font-semibold text-foreground">Araç türüne göre ortalama yaş</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Araç türüne göre ortalama yaş — {car.latestPeriod}</caption>
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th scope="col" className="py-1.5">Tür</th>
                      <th scope="col" className="py-1.5 text-right">Ortalama yaş</th>
                      <th scope="col" className="py-1.5 text-right">Park (adet)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byType.map((r) => (
                      <tr key={r.vehicleType} className="border-b border-border/60">
                        <td className="py-1.5 font-medium text-foreground">{r.label}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatDecimal1(r.averageAge)} yıl</td>
                        <td className="py-1.5 text-right tabular-nums">{formatNumber(r.totalPark)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <p className="text-xs text-muted-foreground">
            Kaynak: TÜİK, Motorlu Kara Taşıtları · {car.latestPeriod}
          </p>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Veri hazırlanıyor — TÜİK serisi kısa süre içinde burada olacak.
        </div>
      )}

      <section className="space-y-1 border-t border-border pt-5 text-sm">
        <p className="text-muted-foreground">Belirli bir aracın bugünkü değerini merak ediyorsanız:</p>
        <p>
          <Link href="/hesapla" prefetch={false} className="font-semibold text-gold-deep hover:underline">
            Aracınız kaç para eder? →
          </Link>
        </p>
        <p>
          <Link href="/istatistikler/markaya-gore-kayit" prefetch={false} className="font-semibold text-gold-deep hover:underline">
            Markalara göre yeni otomobil kayıtları →
          </Link>
        </p>
      </section>
    </main>
  );
}
