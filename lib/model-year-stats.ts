// Saf özetleyici: model_year_stats satırlarını (tüm dönemler, tüm türler) ortalama-yaş
// sayfasının ihtiyacı olan şekle çevirir — D1'e dokunmaz (lib/brand-stats.ts ailesinden).
// Ortalama/medyan yaş VERİDE gelmez; model-yılı dağılımından türetilir. Açık-uçlu "1983_"
// bandı model yılı 1983 kabul edilir (hafif eksik-tahmin; TÜİK'in kendi bandı, şeffaf gösterilir).
import type { ModelYearStatRow } from "@/lib/db";

const TOTAL = "_T";
const OPEN_BUCKET = "1983_";
const OPEN_BUCKET_YEAR = 1983;
const OPEN_BUCKET_LABEL = "1983 ve öncesi";
const INTEGRITY_TOLERANCE = 0.01;

const VEHICLE_TYPE_LABELS: Record<string, string> = {
  toplam: "Tüm taşıtlar", otomobil: "Otomobil", minibus: "Minibüs", otobus: "Otobüs",
  kamyonet: "Kamyonet", kamyon: "Kamyon", motosiklet: "Motosiklet",
  ozel_amacli: "Özel amaçlı", traktor: "Traktör",
};

export type AgeDistributionPoint = { modelYear: number; label: string; age: number; value: number };
export type AgeTrendPoint = { period: number; averageAge: number };
export type ModelYearAgeSummary = {
  latestPeriod: number;
  totalPark: number | null;
  averageAge: number;
  medianAge: number;
  yoyAgeDelta: number | null;
  distribution: AgeDistributionPoint[];
  ageTrend: AgeTrendPoint[];
  showIntegrity: boolean;
};
export type VehicleTypeAgeRow = { vehicleType: string; label: string; averageAge: number; totalPark: number };

type Cohort = { age: number; value: number; year: number; label: string };

/** MODEL_YIL id → cohort yılı+etiketi; "_T" (toplam) → null (cohort değil). */
function cohortYear(modelYear: string): { year: number; label: string } | null {
  if (modelYear === TOTAL) return null;
  if (modelYear === OPEN_BUCKET) return { year: OPEN_BUCKET_YEAR, label: OPEN_BUCKET_LABEL };
  const y = Number(modelYear);
  return Number.isInteger(y) ? { year: y, label: String(y) } : null;
}

/** Verilen dönem+tür için cohort'lar (_T hariç). */
function cohortsFor(rows: ModelYearStatRow[], vehicleType: string, period: number): Cohort[] {
  const out: Cohort[] = [];
  for (const r of rows) {
    if (r.vehicleType !== vehicleType || r.period !== period) continue;
    const cy = cohortYear(r.modelYear);
    if (cy === null) continue;
    out.push({ age: period - cy.year, value: r.value, year: cy.year, label: cy.label });
  }
  return out;
}

function weightedAverageAge(cohorts: Cohort[]): number {
  const total = cohorts.reduce((s, c) => s + c.value, 0);
  if (total === 0) return 0;
  return cohorts.reduce((s, c) => s + c.age * c.value, 0) / total;
}

function weightedMedianAge(cohorts: Cohort[]): number {
  const sorted = cohorts.filter((c) => c.value > 0).sort((a, b) => a.age - b.age);
  const total = sorted.reduce((s, c) => s + c.value, 0);
  if (total === 0) return 0;
  const half = total / 2;
  let cum = 0;
  for (const c of sorted) { cum += c.value; if (cum >= half) return c.age; }
  return sorted[sorted.length - 1].age;
}

export function summarizeModelYearAge(rows: ModelYearStatRow[], vehicleType: string): ModelYearAgeSummary | null {
  const periods = [...new Set(rows.filter((r) => r.vehicleType === vehicleType).map((r) => r.period))].sort((a, b) => a - b);
  if (periods.length === 0) return null;
  const latestPeriod = periods[periods.length - 1];

  const latestCohorts = cohortsFor(rows, vehicleType, latestPeriod);
  if (latestCohorts.length === 0) return null;

  const averageAge = weightedAverageAge(latestCohorts);
  const medianAge = weightedMedianAge(latestCohorts);

  const totalRow = rows.find((r) => r.vehicleType === vehicleType && r.period === latestPeriod && r.modelYear === TOTAL);
  const totalPark = totalRow ? totalRow.value : null;

  const cohortSum = latestCohorts.reduce((s, c) => s + c.value, 0);
  const showIntegrity = totalPark !== null && totalPark > 0
    ? Math.abs(cohortSum - totalPark) / totalPark <= INTEGRITY_TOLERANCE
    : false;

  const prevPeriod = periods[periods.length - 2];
  const yoyAgeDelta = prevPeriod !== undefined
    ? averageAge - weightedAverageAge(cohortsFor(rows, vehicleType, prevPeriod))
    : null;

  const distribution: AgeDistributionPoint[] = latestCohorts
    .map((c) => ({ modelYear: c.year, label: c.label, age: c.age, value: c.value }))
    .sort((a, b) => a.modelYear - b.modelYear);

  const ageTrend: AgeTrendPoint[] = periods.map((p) => ({ period: p, averageAge: weightedAverageAge(cohortsFor(rows, vehicleType, p)) }));

  return { latestPeriod, totalPark, averageAge, medianAge, yoyAgeDelta, distribution, ageTrend, showIntegrity };
}

/** Son dönemde her araç türünün ortalama yaşı + parkı, park DESC ("toplam" hariç — başlıkta
 *  ayrı gösterilir). */
export function summarizeAgeByVehicleType(rows: ModelYearStatRow[], latestPeriod: number): VehicleTypeAgeRow[] {
  const types = [...new Set(rows.filter((r) => r.period === latestPeriod).map((r) => r.vehicleType))];
  const out: VehicleTypeAgeRow[] = [];
  for (const vt of types) {
    if (vt === "toplam") continue;
    const cohorts = cohortsFor(rows, vt, latestPeriod);
    if (cohorts.length === 0) continue;
    const totalRow = rows.find((r) => r.vehicleType === vt && r.period === latestPeriod && r.modelYear === TOTAL);
    out.push({
      vehicleType: vt,
      label: VEHICLE_TYPE_LABELS[vt] ?? vt,
      averageAge: weightedAverageAge(cohorts),
      totalPark: totalRow ? totalRow.value : cohorts.reduce((s, c) => s + c.value, 0),
    });
  }
  return out.sort((a, b) => b.totalPark - a.totalPark);
}
