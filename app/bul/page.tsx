import type { Metadata } from "next";
import Link from "next/link";
import { FINDER_PRESETS } from "@/lib/presets";
import { STAT_PAGES } from "@/lib/stats-pages";
import { getStatsSeries } from "@/lib/catalog";
import { summarizeStats, type StatSummary } from "@/lib/stats";
import { formatNumber, formatSignedPercent, formatPeriod } from "@/lib/format";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_NAME } from "@/lib/site";

// İstatistik kartları D1'den okunur (cached 6s) — sayfa canlı render edilir.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Piyasa — Araç Listeleri ve Türkiye Oto İstatistikleri | ${SITE_NAME}`,
  description:
    "Araç piyasası tek çatıda: TSB değer verisiyle araç listeleri (değerini koruyan, en değerli…) ve TÜİK ile aylık yeni kayıt / ikinci el devir istatistikleri.",
  alternates: { canonical: "/bul" },
};

export default async function Page() {
  // Her metrik için son durum (veri yoksa bölüm gizlenir).
  const stats: { slug: string; shortLabel: string; summary: StatSummary }[] = [];
  for (const p of STAT_PAGES) {
    const series = await getStatsSeries(p.metric).catch(() => []);
    const summary = summarizeStats(series);
    if (summary.latest) stats.push({ slug: p.slug, shortLabel: p.shortLabel, summary });
  }

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Piyasa", href: "/bul" },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Araç piyasası: listeler ve istatistikler
        </h1>
        <p className="text-sm text-muted-foreground">
          TSB değer verisiyle araç listeleri; TÜİK verisiyle aylık piyasa hacmi.
        </p>
      </header>

      <section aria-label="Araç Bulucu listeleri" className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Araç Bulucu listeleri</h2>
        <ol className="overflow-hidden rounded-xl border border-border bg-card">
          {FINDER_PRESETS.map((p, i) => (
            <li key={p.slug}>
              <Link
                href={`/bul/${p.slug}`}
                className="flex items-center gap-3.5 border-b border-border p-4 transition-colors last:border-b-0 hover:bg-muted"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-secondary text-sm font-bold text-primary">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">{p.menuTitle}</span>
                    <span
                      className={
                        "rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase " +
                        (p.axis === "reel"
                          ? "bg-[#E6F1EB] text-[#1F7A54]"
                          : "bg-accent text-accent-foreground")
                      }
                    >
                      {p.axis}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{p.menuDesc}</span>
                </span>
                <span aria-hidden="true" className="text-xl text-muted-foreground">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="px-1 text-xs text-muted-foreground">
          Listeler aylık TSB güncellemesiyle tazelenir; sıralamadır, satılık ilan değildir.
        </p>
      </section>

      {stats.length > 0 && (
        <section aria-label="Türkiye oto istatistikleri" className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">Türkiye oto istatistikleri</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {stats.map(({ slug, shortLabel, summary }) => (
              <Link
                key={slug}
                href={`/istatistikler/${slug}`}
                className="rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {shortLabel} · {formatPeriod(summary.latest!.period)}
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
                  {formatNumber(summary.latest!.value)}
                </p>
                {summary.mom !== null && (
                  <p className={"mt-0.5 text-sm " + (summary.mom < 0 ? "text-destructive" : "text-[#1F7A54]")}>
                    önceki aya göre {formatSignedPercent(summary.mom)}
                  </p>
                )}
              </Link>
            ))}
          </div>
          <p className="px-1 text-xs text-muted-foreground">Kaynak: TÜİK, Motorlu Kara Taşıtları.</p>
        </section>
      )}
    </main>
  );
}
