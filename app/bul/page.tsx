import type { Metadata } from "next";
import Link from "next/link";
import { FINDER_PRESETS, type FinderAxis } from "@/lib/presets";
import { STAT_PAGES } from "@/lib/stats-pages";
import { getStatsSeries, getProvinceSnapshot, getBrandStatsSnapshot } from "@/lib/catalog";
import { summarizeStats, type StatSummary } from "@/lib/stats";
import { summarizeBrandStats } from "@/lib/brand-stats";
import { formatNumber, formatSignedPercent, formatPeriod } from "@/lib/format";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_NAME } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

// İstatistik kartları D1'den okunur (cached 6s) — sayfa canlı render edilir.
export const dynamic = "force-dynamic";

// Spec İlke #4: reel/fiyat/yaş aileleri hub'da ayrı gruplarda — karışmasınlar.
// Her grup başlığı tek satır açıklamalı (spec §Hub gruplaması).
const PRESET_GROUPS: { axis: FinderAxis; heading: string; desc: string }[] = [
  {
    axis: "reel",
    heading: "Reel değer (son 12 ay, TÜFE düzeltmeli)",
    desc: "TÜİK genel TÜFE ile düzeltilmiş TSB kasko değerinin son 12 aydaki değişimi.",
  },
  {
    axis: "yas",
    heading: "Yaşa göre değer kaybı (model yılı farkı)",
    desc: "Aynı modelin farklı model yıllarının bugünkü TSB kasko değerleri karşılaştırılır.",
  },
  {
    axis: "fiyat",
    heading: "Güncel değer",
    desc: "Güncel TSB kasko referans değerine göre sıralama.",
  },
];

const AXIS_BADGE_LABEL: Record<FinderAxis, string> = { reel: "reel", fiyat: "fiyat", yas: "yaş" };
const AXIS_BADGE_CLASS: Record<FinderAxis, string> = {
  reel: "bg-[#E6F1EB] text-[#1F7A54]",
  fiyat: "bg-accent text-accent-foreground",
  yas: "bg-secondary text-primary",
};

export const metadata: Metadata = pageMetadata({
  title: `Piyasa — Araç Listeleri ve Türkiye Oto İstatistikleri | ${SITE_NAME}`,
  description:
    "Araç piyasası tek çatıda: TSB değer verisiyle araç listeleri (değerini koruyan, en değerli…) ve TÜİK ile aylık yeni kayıt / ikinci el devir istatistikleri.",
  path: "/bul",
});

export default async function Page() {
  // Her metrik için son durum (veri yoksa bölüm gizlenir).
  const stats: { slug: string; shortLabel: string; summary: StatSummary }[] = [];
  for (const p of STAT_PAGES) {
    const series = await getStatsSeries(p.metric).catch(() => []);
    const summary = summarizeStats(series);
    if (summary.latest) stats.push({ slug: p.slug, shortLabel: p.shortLabel, summary });
  }
  // İl haritası kartı — il kesiti varsa gösterilir.
  const provinceSnapshot = await getProvinceSnapshot().catch(() => []);
  const provinceLatest = provinceSnapshot.length > 0 ? Math.max(...provinceSnapshot.map((r) => r.period)) : null;
  // Markaya göre kayıt kartı — snapshot boşsa (henüz backfill gelmediyse) kart yok.
  const brandSnapshot = await getBrandStatsSnapshot().catch(() => []);
  const brandSummary = summarizeBrandStats(brandSnapshot);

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

      <section aria-label="Araç Bulucu listeleri" className="space-y-4">
        <h2 className="text-sm font-semibold text-foreground">Araç Bulucu listeleri</h2>
        {PRESET_GROUPS.map((group) => {
          const presets = FINDER_PRESETS.filter((p) => p.axis === group.axis);
          if (presets.length === 0) return null;
          return (
            <div key={group.axis} className="space-y-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.heading}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">{group.desc}</p>
              </div>
              <ol className="overflow-hidden rounded-xl border border-border bg-card">
                {presets.map((p, i) => (
                  <li key={p.slug}>
                    <Link
                      href={`/bul/${p.slug}`}
                      prefetch={false}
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
                              AXIS_BADGE_CLASS[p.axis]
                            }
                          >
                            {AXIS_BADGE_LABEL[p.axis]}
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
            </div>
          );
        })}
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
                prefetch={false}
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
            {provinceLatest !== null && (
              <Link
                href="/istatistikler/illere-gore-devir"
                prefetch={false}
                className="rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  İllere göre devir · {formatPeriod(provinceLatest)}
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">81 il</p>
                <p className="mt-0.5 text-sm text-muted-foreground">Harita, arama ve il tablosu →</p>
              </Link>
            )}
            {brandSummary?.leader && (
              <Link
                href="/istatistikler/markaya-gore-kayit"
                prefetch={false}
                className="rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  MARKAYA GÖRE KAYIT · {formatPeriod(brandSummary.period)}
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                  {brandSummary.leader.name}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {formatNumber(brandSummary.leader.value)} kayıt · otomobil
                </p>
              </Link>
            )}
          </div>
          <p className="px-1 text-xs text-muted-foreground">Kaynak: TÜİK, Motorlu Kara Taşıtları.</p>
        </section>
      )}
    </main>
  );
}
