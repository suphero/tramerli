const currency = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  maximumFractionDigits: 0,
});

const percent = new Intl.NumberFormat("tr-TR", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** Formats a whole-TRY amount, e.g. 381938 -> "₺381.938". */
export function formatCurrency(value: number): string {
  return currency.format(value);
}

/** Formats a 0..1 ratio as a percent, e.g. 0.2562 -> "%25,6". */
export function formatPercent(ratio: number): string {
  return percent.format(ratio);
}
