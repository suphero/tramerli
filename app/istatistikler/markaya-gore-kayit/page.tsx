import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { getBrandStatsSnapshot } from "@/lib/catalog";
import { summarizeBrandStats } from "@/lib/brand-stats";
import { formatNumber, formatPercent, formatSignedPercent, formatPeriod } from "@/lib/format";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

// Veri canlı D1'den okunur (aylık TÜİK güncellemesi cron'la düşer) — hub'la aynı model.
export const dynamic = "force-dynamic";

const H1 = "Türkiye'de markalara göre yeni otomobil kayıtları";
const TITLE = "Markalara Göre Yeni Otomobil Kayıtları (TÜİK) | Tramerli";
const DESCRIPTION =
  "Türkiye'de markalara göre aylık yeni otomobil kayıt sayıları ve payları — TÜİK Motorlu Kara " +
  "Taşıtları verisiyle, yalnız otomobil kapsamında. Lider marka, sıralama tablosu ve aylık değişim.";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/istatistikler/markaya-gore-kayit",
});

export default async function Page() {
  // D1 hatası boş-veri durumuna düşer — sayfa 500 vermez (hub'la aynı desen).
  const snapshot = await getBrandStatsSnapshot().catch(() => []);
  const summary = summarizeBrandStats(snapshot);

  const datasetJsonLd = summary && {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: H1,
    description: DESCRIPTION,
    url: `${SITE_URL}/istatistikler/markaya-gore-kayit`,
    creator: { "@type": "Organization", name: "Türkiye İstatistik Kurumu (TÜİK)" },
    publisher: { "@type": "Organization", name: SITE_NAME },
    // Yalnız son 2 dönemin kesiti elimizde (tam seri değil) — [slug]/il sayfalarının
    // aksine temporalCoverage burada verilmez (illere-gore-devir hub'ıyla aynı karar).
    isAccessibleForFree: true,
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      {datasetJsonLd && <JsonLd data={datasetJsonLd} />}
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Piyasa", href: "/bul" },
          { name: "Markaya göre kayıt", href: "/istatistikler/markaya-gore-kayit" },
        ]}
      />
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{H1}</h1>
        <p className="text-[15px] leading-relaxed text-muted-foreground">
          Markaya göre yeni kayıt, o ay trafiğe ilk kez çıkan otomobil sayısının markalara
          dağılımıdır. Rakamlar TÜİK&apos;in Motorlu Kara Taşıtları bülteninden gelir ve aylık
          güncellenir.
        </p>
        <p className="text-xs text-muted-foreground">
          Bu sayfa yalnızca otomobili kapsar (ticari araç ve motosiklet hariç). Tüm taşıt
          türlerini kapsayan genel tabloyu görmek için:{" "}
          <Link href="/istatistikler/yeni-kayit" prefetch={false} className="font-semibold text-gold-deep hover:underline">
            Aylık yeni kayıt istatistikleri →
          </Link>
        </p>
      </header>

      {summary ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {summary.total !== null && (
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Toplam otomobil kaydı · {formatPeriod(summary.period)}
                </p>
                <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
                  {formatNumber(summary.total)}
                </p>
                {summary.totalMom !== null && (
                  <p className={"mt-1.5 text-sm " + (summary.totalMom < 0 ? "text-destructive" : "text-[#1F7A54]")}>
                    önceki aya göre {formatSignedPercent(summary.totalMom)}
                  </p>
                )}
              </div>
            )}
            {summary.leader && (
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Lider marka · otomobil
                </p>
                <p className="mt-1 text-3xl font-bold tracking-tight text-foreground">{summary.leader.name}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {formatNumber(summary.leader.value)} kayıt
                </p>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Markalara göre yeni otomobil kayıtları — {formatPeriod(summary.period)}</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-1.5 pr-2">Sıra</th>
                  <th scope="col" className="py-1.5">Marka</th>
                  <th scope="col" className="py-1.5 text-right">Kayıt</th>
                  {summary.showShare && (
                    <th scope="col" className="py-1.5 text-right">Pay</th>
                  )}
                  <th scope="col" className="py-1.5 text-right">Değişim</th>
                </tr>
              </thead>
              <tbody>
                {summary.brandRows.map((r, i) => (
                  <tr key={r.code} className="border-b border-border/60">
                    <td className="py-1.5 pr-2 tabular-nums text-muted-foreground">{i + 1}</td>
                    <td className="py-1.5 font-medium text-foreground">{r.name}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatNumber(r.value)}</td>
                    {summary.showShare && (
                      <td className="py-1.5 text-right tabular-nums">
                        {summary.total !== null ? formatPercent(r.value / summary.total) : "—"}
                      </td>
                    )}
                    <td className="py-1.5 text-right tabular-nums">
                      {r.mom !== null ? (
                        <span className={r.mom < 0 ? "text-destructive" : "text-[#1F7A54]"}>
                          {formatSignedPercent(r.mom)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
                {/* "Diğer" — TÜİK'in kendi toplulaştırma etiketi (MARKA boyutunda _O):
                    v1'deki gibi en sonda ayrık satır, sıra numarasız. 0-satır kuralından
                    MUAF — değeri 0 olsa da gösterilir (spec v1.1 madde 2, rev2 2026-07-04). */}
                {summary.otherRow && (
                  <tr className="border-t-2 border-border text-muted-foreground">
                    <td className="py-1.5 pr-2">—</td>
                    <td className="py-1.5 font-medium">{summary.otherRow.name}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatNumber(summary.otherRow.value)}</td>
                    {summary.showShare && (
                      <td className="py-1.5 text-right tabular-nums">
                        {summary.total !== null ? formatPercent(summary.otherRow.value / summary.total) : "—"}
                      </td>
                    )}
                    <td className="py-1.5 text-right tabular-nums">
                      {summary.otherRow.mom !== null ? (
                        <span className={summary.otherRow.mom < 0 ? "text-destructive" : "text-[#1F7A54]"}>
                          {formatSignedPercent(summary.otherRow.mom)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-muted-foreground">
            Küçük hacimli markalar TÜİK tarafından &quot;Diğer&quot; başlığı altında
            toplulaştırılır ve tabloda tek satır olarak gösterilir.
          </p>
          <p className="text-xs text-muted-foreground">
            Bu ay kaydı olmayan markalar listelenmez; yalnızca önceki ay kaydı olup bu ay
            sıfıra düşen markalar 0 ile ve gerçek değişim yüzdesiyle gösterilmeye devam eder.
          </p>
          <p className="text-xs text-muted-foreground">
            Kaynak: TÜİK, Motorlu Kara Taşıtları · {formatPeriod(summary.period)}
          </p>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Veri hazırlanıyor — TÜİK serisi kısa süre içinde burada olacak.
        </div>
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
        <p>
          <Link href="/istatistikler/ortalama-arac-yasi" prefetch={false} className="font-semibold text-gold-deep hover:underline">
            Türkiye&apos;de ortalama araç yaşı →
          </Link>
        </p>
      </section>
    </main>
  );
}
