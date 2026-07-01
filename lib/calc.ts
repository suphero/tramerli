// Port of tramerli-backend/internal/domain/calc.go. Pure arithmetic.
export type Tramer = { priceAtDate: number; amount: number };
export type CalcResult = {
  currentPrice: number;
  totalRatio: number;
  currentTramer: number;
  valueWithTramer: number;
  warnings: string[];
};

export function calculate(currentPrice: number, tramers: Tramer[]): CalcResult {
  const warnings: string[] = [];
  let totalRatio = 0;
  for (const t of tramers) {
    if (t.priceAtDate <= 0) {
      warnings.push("a tramer had no valid insurance price at its date and was skipped");
      continue;
    }
    totalRatio += t.amount / t.priceAtDate;
  }
  if (totalRatio > 1) {
    warnings.push("total tramer ratio exceeds 100%; value clamped to 0");
    totalRatio = 1;
  }
  if (totalRatio < 0) {
    warnings.push("total tramer ratio is negative; clamped to 0");
    totalRatio = 0;
  }
  const currentTramer = Math.round(currentPrice * totalRatio); // matches Go math.Round for positive values
  let valueWithTramer = currentPrice - currentTramer;
  if (valueWithTramer < 0) valueWithTramer = 0;
  return { currentPrice, totalRatio, currentTramer, valueWithTramer, warnings };
}

export type MonthPriceInput = { period: string; price: number; validTo: string };
export type DatedTramer = { date: string; priceAtDate: number; amount: number };
export type MonthValue = { period: string; tramersiz: number; tramerli: number };

export function calculateSeries(history: MonthPriceInput[], tramers: DatedTramer[]): MonthValue[] {
  const out: MonthValue[] = [];
  for (let i = 0; i < history.length; i++) {
    const m = history[i];
    const isLast = i === history.length - 1;
    let ratio = 0;
    for (const t of tramers) {
      if (t.priceAtDate <= 0) continue;
      if (t.date < m.validTo || isLast) ratio += t.amount / t.priceAtDate; // ISO string compare == chronological
    }
    if (ratio > 1) ratio = 1;
    if (ratio < 0) ratio = 0;
    let tramerli = m.price - Math.round(m.price * ratio);
    if (tramerli < 0) tramerli = 0;
    out.push({ period: m.period, tramersiz: m.price, tramerli });
  }
  return out;
}
