import Link from "next/link";
import { getProvinceSnapshot } from "@/lib/catalog";
import { PROVINCES } from "@/lib/provinces";
import { formatNumber, formatSignedPercent } from "@/lib/format";
import { ProvinceExplorer } from "@/components/ProvinceExplorer";

/**
 * Hub'ın "İllere göre devir" bölümü — yalnız `/istatistikler/ikinci-el-devir`
 * sayfası bunu render eder (page.tsx tarafında slug kontrolüyle). Snapshot
 * boşsa (veri henüz gelmemiş) bölüm hiç render edilmez (spec: hata yönetimi).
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

  // Tablo her zaman 81 satır — PROVINCES tam listesi üzerinden döner, snapshot
  // yalnız değerleri doldurur (eksik iller "—" gösterir, satır kaybolmaz).
  const rows = PROVINCES.map((p) => {
    const value = data[p.code];
    const prevValue = prevData[p.code];
    const change = value !== undefined && prevValue ? (value - prevValue) / prevValue : null;
    return { ...p, value, change };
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
      <ProvinceExplorer data={data} prevData={prevData}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">81 ilin ikinci el araç devir istatistikleri</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="py-1.5 font-semibold">
                  İl
                </th>
                <th scope="col" className="py-1.5 text-right font-semibold">
                  Son ay
                </th>
                <th scope="col" className="py-1.5 text-right font-semibold">
                  Değişim
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} data-name={r.name} className="border-b border-border/60">
                  <td className="py-1.5">
                    <Link
                      href={`/istatistikler/ikinci-el-devir/${r.slug}`}
                      className="font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {r.name}
                    </Link>
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {r.value !== undefined ? formatNumber(r.value) : "—"}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {r.change !== null ? (
                      <span className={r.change < 0 ? "text-destructive" : "text-[#1F7A54]"}>
                        {formatSignedPercent(r.change)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ProvinceExplorer>
    </section>
  );
}
