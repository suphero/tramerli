import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getStatPage } from "@/lib/stats-pages";
import { getStatsSeries, getStatsBreakdown } from "@/lib/catalog";
import { summarizeStats } from "@/lib/stats";
import { StatsChart } from "@/components/StatsChart";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { formatNumber, formatSignedPercent, formatPeriod } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

// Veri canlı D1'den okunur (aylık TÜİK güncellemesi cron'la düşer).
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

const TYPE_LABELS: Record<string, string> = {
  toplam: "Toplam", otomobil: "Otomobil", motosiklet: "Motosiklet", kamyonet: "Kamyonet",
  kamyon: "Kamyon", minibus: "Minibüs", otobus: "Otobüs", ozel_amacli: "Özel amaçlı", traktor: "Traktör",
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const page = getStatPage(slug);
  if (!page) return {};
  return pageMetadata({
    title: page.title,
    description: page.description,
    path: `/istatistikler/${slug}`,
  });
}

export default async function Page({ params }: { params: Params }) {
  const { slug } = await params;
  const page = getStatPage(slug);
  if (!page) notFound();

  // D1 hatası boş-veri durumuna düşer — sayfa 500 vermez (spec).
  const [series, breakdown] = await Promise.all([
    getStatsSeries(page.metric).catch(() => []),
    getStatsBreakdown(page.metric).catch(() => null),
  ]);
  const { latest, mom, yoy } = summarizeStats(series);

  // çağırıp çözülmüş elemanı gömüyoruz — React'in düz client render'ı (testler
  // dahil) nested async component'i desteklemez, yalnız Next'in RSC akışı destekler.
  const datasetJsonLd = latest && {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: page.h1,
    description: page.description,
    url: `${SITE_URL}/istatistikler/${slug}`,
    creator: { "@type": "Organization", name: "Türkiye İstatistik Kurumu (TÜİK)" },
    publisher: { "@type": "Organization", name: SITE_NAME },
    temporalCoverage: `${String(series[0].period).slice(0, 4)}-${String(series[0].period).slice(4)}/${String(latest.period).slice(0, 4)}-${String(latest.period).slice(4)}`,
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
          { name: page.h1, href: `/istatistikler/${slug}` },
        ]}
      />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{page.h1}</h1>
        <p className="text-[15px] leading-relaxed text-muted-foreground">{page.intro}</p>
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

          <StatsChart series={series} label={page.h1} />

          {breakdown && (() => {
            // "toplam" satırı zaten yukarıdaki başlık rakamıyla aynı — kırılım
            // tablosunda tekrar etmesin (hem içerik tekrarı hem "159.623"in iki
            // kez basılması metin sorgularını belirsizleştirir).
            const rows = breakdown.rows.filter((r) => r.vehicleType !== "toplam");
            return rows.length > 0 && (
              <section aria-label="Taşıt türü kırılımı" className="space-y-2">
                <h2 className="text-sm font-semibold text-foreground">
                  {formatPeriod(breakdown.period)} — taşıt türüne göre
                </h2>
                <table className="w-full text-sm">
                  <caption className="sr-only">Taşıt türü kırılımı</caption>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.vehicleType} className="border-b border-border/60">
                        <td className="py-1.5 text-muted-foreground">{TYPE_LABELS[r.vehicleType] ?? r.vehicleType}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatNumber(r.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            );
          })()}

          <p className="text-xs text-muted-foreground">
            Kaynak: TÜİK, Motorlu Kara Taşıtları · {formatPeriod(latest.period)}
          </p>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Veri hazırlanıyor — TÜİK serisi kısa süre içinde burada olacak.
        </div>
      )}

      {/* Yalnız devir hub'ında — il bazlı kırılım diğer istatistik sayfalarına eklenmez. */}
      {slug === "ikinci-el-devir" && (
        <Link
          href="/istatistikler/illere-gore-devir"
          prefetch={false}
          className="block rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
        >
          <p className="font-semibold text-foreground">İllere göre devir →</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            81 ilin aylık devir haritası, il araması ve sıralanabilir tablo.
          </p>
        </Link>
      )}

      {/* Yalnız yeni-kayit hub'ında — marka kırılımı bu sayfaya (toplam taşıt) özel, diğer
          istatistik sayfalarına eklenmez (illere-gore-devir link kartı deseninin eşi). */}
      {slug === "yeni-kayit" && (
        <Link
          href="/istatistikler/markaya-gore-kayit"
          prefetch={false}
          className="block rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
        >
          <p className="font-semibold text-foreground">Markalara göre kayıt →</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Yeni otomobil kayıtlarının markalara göre sıralaması ve payları.
          </p>
        </Link>
      )}

      <section className="space-y-1 border-t border-border pt-5 text-sm">
        <p className="text-muted-foreground">
          Bu sayfa piyasa hacmini gösterir; belirli bir aracın değerini merak ediyorsanız:
        </p>
        <p>
          <Link href="/hesapla" prefetch={false} className="font-semibold text-gold-deep hover:underline">
            Aracınız kaç para eder? →
          </Link>
        </p>
      </section>
    </main>
  );
}
