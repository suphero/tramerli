import { getProvinceSnapshot } from "@/lib/catalog";
import { PROVINCES } from "@/lib/provinces";
import { ProvinceExplorer, type ProvinceRow } from "@/components/ProvinceExplorer";

/**
 * Hub'ın "İllere göre devir" bölümü — yalnız `/istatistikler/ikinci-el-devir`
 * sayfası bunu render eder (page.tsx tarafında slug kontrolüyle). Snapshot
 * boşsa (veri henüz gelmemiş) bölüm hiç render edilmez (spec: hata yönetimi).
 * Tablo satırlarını serializable prop olarak hazırlar; render + arama +
 * sıralama ProvinceExplorer'da (client — SSR ilk HTML'i 81 linki yine içerir).
 */
export async function ProvinceSection() {
  const snapshot = await getProvinceSnapshot().catch(() => []);
  if (snapshot.length === 0) return null;

  const periods = [...new Set(snapshot.map((r) => r.period))].sort((a, b) => b - a);
  const [latestPeriod, prevPeriod] = periods;

  const data: Record<string, number> = {};
  const prevData: Record<string, number> = {};
  for (const row of snapshot) {
    if (row.period === latestPeriod) data[row.code] = row.value;
    else if (prevPeriod !== undefined && row.period === prevPeriod) prevData[row.code] = row.value;
  }

  // Tablo her zaman 81 satır — PROVINCES tam listesi üzerinden üretilir, snapshot
  // yalnız değerleri doldurur (eksik iller "—" gösterir, satır kaybolmaz).
  const rows: ProvinceRow[] = PROVINCES.map((p) => {
    const value = data[p.code] ?? null;
    const prevValue = prevData[p.code];
    const mom = value !== null && prevValue ? (value - prevValue) / prevValue : null;
    return { code: p.code, name: p.name, slug: p.slug, value, mom };
  });

  return (
    <section
      aria-labelledby="illere-gore-devir-baslik"
      className="mt-8 space-y-4 border-t border-border pt-6"
    >
      <div className="space-y-1">
        <h2 id="illere-gore-devir-baslik" className="text-xl font-bold text-foreground">
          İllere göre devir
        </h2>
        <p className="text-sm text-muted-foreground">
          81 ilin aylık devir sayıları ve bir önceki aya göre değişimi.
        </p>
      </div>
      <ProvinceExplorer data={data} prevData={prevData} period={latestPeriod} rows={rows} />
    </section>
  );
}
