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

const longDate = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const monthYear = new Intl.DateTimeFormat("tr-TR", {
  month: "long",
  year: "numeric",
});

/** Parses a YYYY-MM-DD string into a local Date (avoids UTC off-by-one drift). */
function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Formats the validity window of the current price as an inclusive Turkish range,
 * e.g. ("2026-06-01", "2026-07-01") -> "1 Haziran 2026 – 30 Haziran 2026 için geçerli".
 * `validTo` is half-open (the 1st of the next month), so the inclusive end is one day earlier.
 */
export function formatPriceValidity(validFrom: string, validTo: string): string {
  const from = parseISODate(validFrom);
  const exclusiveEnd = parseISODate(validTo);
  const inclusiveEnd = new Date(
    exclusiveEnd.getFullYear(),
    exclusiveEnd.getMonth(),
    exclusiveEnd.getDate() - 1
  );
  return `${longDate.format(from)} – ${longDate.format(inclusiveEnd)} için geçerli`;
}

/** Formats a YYYY-MM-DD as "Haziran 2026" — used for the "en son veri" note. */
export function formatMonthYear(iso: string): string {
  return monthYear.format(parseISODate(iso));
}

/**
 * Days we tolerate past a window's close before treating the latest price as
 * stale. A new month's data usually lands a few days into the NEXT month, so a
 * small grace period avoids a false "outdated" warning every 1st-of-month while
 * still catching data that is genuinely months behind. Tune to ingestion cadence.
 */
const STALE_GRACE_DAYS = 10;

/**
 * Decides whether the current price is "stale" — i.e. the most recent period the
 * data pipeline has is older than it should be, so the reference value may not
 * reflect today's market.
 *
 * `CurrentPrice` simply picks the newest available period, so when the pipeline
 * has not ingested recent months this window can be old. We flag it once `now`
 * is more than STALE_GRACE_DAYS past the window's (exclusive) close.
 *
 * @param validTo - half-open end of the price's validity window (YYYY-MM-DD,
 *                  the 1st of the month AFTER the price's period).
 * @param now     - the reference "today" (injected so this stays pure & testable).
 * @returns true when the card should show the "may be outdated" warning.
 */
export function isPriceStale(validTo: string, now: Date): boolean {
  const windowClose = parseISODate(validTo);
  const graceCutoff = new Date(
    windowClose.getFullYear(),
    windowClose.getMonth(),
    windowClose.getDate() + STALE_GRACE_DAYS
  );
  return now >= graceCutoff;
}

/**
 * Türkiye'de içinde bulunulan yıl. Sunucu (UTC) ve tarayıcı aynı yılı bulsun diye yerel saat
 * kullanılmaz; Türkiye 2016'dan beri hep UTC+3'tür. Blood karşılığı: tr.current_year.
 */
export function currentYear(now: number = Date.now()): number {
  return new Date(now + 3 * 3_600_000).getUTCFullYear();
}

/** Formats a ratio with an explicit sign, e.g. 0.096 -> "+%9,6", -0.007 -> "−%0,7". */
const signedPercent = new Intl.NumberFormat("tr-TR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatSignedPercent(ratio: number): string {
  const sign = ratio < 0 ? "−" : "+"; // U+2212 minus to match the design
  return sign + signedPercent.format(Math.abs(ratio));
}

/** Formats a YYYYMM period int as Turkish month-year, e.g. 202505 -> "Mayıs 2025". */
export function formatPeriod(period: number): string {
  const y = Math.floor(period / 100);
  const m = period % 100;
  return monthYear.format(new Date(y, m - 1, 1));
}

const plainNumber = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });

/** Adet/sayı biçimi, örn. 159623 -> "159.623" (₺'siz — TÜİK istatistik sayıları). */
export function formatNumber(value: number): string {
  return plainNumber.format(value);
}

const oneDecimal = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Tek ondalıklı sayı (tr-TR), örn. 14.32 -> "14,3" — ortalama yaş gibi ondalıklar için. */
export function formatDecimal1(value: number): string {
  return oneDecimal.format(value);
}

const usd = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** Whole-USD, tr-TR grouping with $ sign, e.g. 12500 -> "$12.500". */
export function formatUsd(value: number): string {
  // Intl "USD" tr-TR "$12.500" verir (bazı ortamlarda "US$"); NBSP/uzun ön ek gelirse normalize et.
  return usd.format(value).replace(/^US\$\s?/, "$").replace(/ /g, "");
}
