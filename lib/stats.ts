// TÜİK istatistik serisi özetleyicisi: son dönem + MoM/YoY. Saf — sayfa ve hub kartları kullanır.
export type StatPoint = { period: number; value: number };
export type StatSummary = { latest: StatPoint | null; mom: number | null; yoy: number | null };

/** period YYYYMM'de bir ay geri gider (Ocak → önceki yıl Aralık). */
function prevMonth(period: number): number {
  return period % 100 === 1 ? period - 100 + 11 : period - 1;
}

export function summarizeStats(series: StatPoint[]): StatSummary {
  if (series.length === 0) return { latest: null, mom: null, yoy: null };
  const byPeriod = new Map(series.map((p) => [p.period, p.value]));
  const latest = series[series.length - 1];
  const momBase = byPeriod.get(prevMonth(latest.period));
  const yoyBase = byPeriod.get(latest.period - 100);
  return {
    latest,
    mom: momBase !== undefined && momBase > 0 ? latest.value / momBase - 1 : null,
    yoy: yoyBase !== undefined && yoyBase > 0 ? latest.value / yoyBase - 1 : null,
  };
}
