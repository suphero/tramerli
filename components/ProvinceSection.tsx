import { getProvinceSnapshot, type ProvinceStatRow } from "@/lib/catalog";
import { PROVINCES } from "@/lib/provinces";
import { ProvinceExplorer, type ProvinceRow } from "@/components/ProvinceExplorer";
import type { Snap } from "@/components/TurkeyMap";

/** Bir metriğin snapshot satırlarını (son iki dönem) `{data, prevData, period}`e
 *  çevirir — devir/kayit/park'ın üçü de aynı şekilde province_stats'tan gelir.
 *  Satır yoksa null (ilgili akış henüz gelmemiş — çağıran taraf degrade eder). */
function toSnap(rows: ProvinceStatRow[]): Snap | null {
  if (rows.length === 0) return null;
  const periods = [...new Set(rows.map((r) => r.period))].sort((a, b) => b - a);
  const [latestPeriod, prevPeriod] = periods;
  const data: Record<string, number> = {};
  const prevData: Record<string, number> = {};
  for (const row of rows) {
    if (row.period === latestPeriod) data[row.code] = row.value;
    else if (prevPeriod !== undefined && row.period === prevPeriod) prevData[row.code] = row.value;
  }
  return { data, prevData, period: latestPeriod };
}

/**
 * Hub'ın "İllere göre devir" bölümü — yalnız `/istatistikler/ikinci-el-devir`
 * sayfası bunu render eder (page.tsx tarafında slug kontrolüyle). Üç metrik
 * (devir/kayit/park) paralel çekilir; her biri ayrı ayrı `.catch(() => [])`
 * ile degrade eder — biri başarısız olsa da diğerleri render edilir. Devir
 * snapshot'ı boşsa (veri henüz gelmemiş) bölüm hiç render edilmez (spec: hata
 * yönetimi); kayit/park boşsa yalnız ilgili alanlar null olur, bölüm yine
 * render edilir (TurkeyMap kendi buton görünürlüğünü metrics prop'undan türetir).
 * Tablo satırlarını serializable prop olarak hazırlar; render + arama +
 * sıralama ProvinceExplorer'da (client — SSR ilk HTML'i 81 linki yine içerir).
 */
export async function ProvinceSection() {
  const [devirRows, kayitRows, parkRows] = await Promise.all([
    getProvinceSnapshot("devir").catch(() => []),
    getProvinceSnapshot("kayit").catch(() => []),
    getProvinceSnapshot("park").catch(() => []),
  ]);

  const devirSnap = toSnap(devirRows);
  if (!devirSnap) return null;
  const kayitSnap = toSnap(kayitRows) ?? undefined;
  const parkSnap = toSnap(parkRows) ?? undefined;

  // Dürüstlük kuralı: likidite yalnız devir ve park AYNI son dönemdeyse hesaplanır
  // (aksi halde metrik başına damga gerekirdi — burada tek gösterge "—" ile susar,
  // TurkeyMap de kendi Likidite butonunu aynı kuralla ayrıca gizler).
  const likiditeReady = !!parkSnap && parkSnap.period === devirSnap.period;
  // Aynı kural kayıt kolonu için: tablo tek damga bağlamında yaşar, dönem ayrışırsa
  // kolon "—" susar (harita metrik-başına damgasıyla göstermeye devam eder).
  const kayitReady = !!kayitSnap && kayitSnap.period === devirSnap.period;

  // Tablo her zaman 81 satır — PROVINCES tam listesi üzerinden üretilir, snapshot'lar
  // yalnız değerleri doldurur (eksik iller "—" gösterir, satır kaybolmaz).
  const rows: ProvinceRow[] = PROVINCES.map((p) => {
    const value = devirSnap.data[p.code] ?? null;
    const prevValue = devirSnap.prevData[p.code];
    const mom = value !== null && prevValue ? (value - prevValue) / prevValue : null;
    const kayit = kayitReady ? (kayitSnap!.data[p.code] ?? null) : null;
    const parkValue = likiditeReady ? parkSnap!.data[p.code] : undefined;
    const likidite = value !== null && parkValue && parkValue > 0 ? value / parkValue : null;
    return { code: p.code, name: p.name, slug: p.slug, value, mom, kayit, likidite };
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
          81 ilin aylık devir, kayıt ve likidite (devir ÷ park) istatistikleri.
        </p>
      </div>
      <ProvinceExplorer metrics={{ devir: devirSnap, kayit: kayitSnap, park: parkSnap }} rows={rows} />
    </section>
  );
}
