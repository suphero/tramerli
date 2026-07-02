// Yaş (model yılı) bazlı değer analizi — saf; client+server ortak (server-only YOK).
// İşaret konvansiyonu: yaşlanma yönünde fark = eski fiyat − yeni fiyat (negatif = kayıp).
export type YearPrice = { year: number; price: number };

export function medianByYear(rows: YearPrice[]): YearPrice[] {
  const byYear = new Map<number, number[]>();
  for (const r of rows) {
    const arr = byYear.get(r.year) ?? [];
    arr.push(r.price);
    byYear.set(r.year, arr);
  }
  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, prices]) => {
      prices.sort((a, b) => a - b);
      const mid = Math.floor(prices.length / 2);
      const price = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
      return { year, price };
    });
}

/** Sıralı kopya üzerinden orta değer (çift sayıda iki ortanın ortalaması). Boş dizi → çağıran boş vermez. */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export type YearDrop = { newerYear: number; olderYear: number; amount: number; ratio: number };

/** Ardışık model yılı çiftleri; boşluklu yıllar çift üretmez. */
export function yearlyDrops(series: YearPrice[]): YearDrop[] {
  const sorted = [...series].sort((a, b) => a.year - b.year);
  const out: YearDrop[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const older = sorted[i - 1], newer = sorted[i];
    if (newer.year - older.year !== 1 || newer.price <= 0) continue;
    const amount = older.price - newer.price;
    out.push({ newerYear: newer.year, olderYear: older.year, amount, ratio: amount / newer.price });
  }
  return out;
}

export function avgYearlyDrop(series: YearPrice[]): { amount: number; ratio: number } | null {
  const drops = yearlyDrops(series);
  if (drops.length === 0) return null;
  const sum = drops.reduce((a, d) => ({ amount: a.amount + d.amount, ratio: a.ratio + d.ratio }), { amount: 0, ratio: 0 });
  return { amount: sum.amount / drops.length, ratio: sum.ratio / drops.length };
}
