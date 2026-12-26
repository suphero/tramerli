// t query paramı sözleşmesi (paylaşım linkleri): tek doğruluk kaynağı.
// Client + server ortak dosya — server-only IMPORT ETME.
import type { Tramer } from "@/lib/api";
import { currentYear } from "@/lib/format";

export const MAX_URL_TRAMERS = 10;

// Katı YYYY-MM-DD + gerçek takvim tarihi; değer SQL string karşılaştırmasına
// girer (lib/db.ts priceAt) — bozuk tarih sessizce hiçbir şeyle eşleşmez.
export function isValidISODate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

/** `t` param değer(ler)ini Tramer listesine çevirir. Geçersizler sessizce
 *  atlanır; ilk MAX_URL_TRAMERS kayıt alınır — sayfa/og asla kırılmaz. */
export function parseTramerParams(value: string | string[] | undefined | null): Tramer[] {
  if (!value) return [];
  const raw = Array.isArray(value) ? value : [value];
  const out: Tramer[] = [];
  for (const item of raw) {
    if (out.length >= MAX_URL_TRAMERS) break;
    const sep = item.indexOf(":");
    if (sep <= 0) continue;
    const date = item.slice(0, sep);
    const amount = Number(item.slice(sep + 1));
    if (!isValidISODate(date) || !Number.isInteger(amount) || amount < 0) continue;
    out.push({ date, amount });
  }
  return out;
}

/** Araç yılından önceki ya da içinde bulunulan yıldan sonraki tramer kayıtlarını eler —
 *  og görseli ve sayfa hidrasyonu aynı kayıt kümesini kullansın diye
 *  (TramerRows.toTramers'ın yıl filtresiyle hizalı). */
export function clampTramersToVehicleYear(
  tramers: Tramer[],
  vehicleYear: number,
  maxYear: number = currentYear()
): Tramer[] {
  return tramers.filter((t) => {
    const y = Number(t.date.slice(0, 4));
    return y >= vehicleYear && y <= maxYear;
  });
}

/** "Paylaş" düğmesinin linke eklediği anahtar: önizlemede site görseli yerine fiyatlı görsel çıkar.
 *  Tramerli linklerde gerekmez. Her araç sayfası fiyatlı görsel verseydi botlar on binlerce görsel çizdirirdi. */
export const SHARE_KEY = "paylas";

/** Tramer listesini query string'e çevirir ("" | "t=…&t=…"). */
export function serializeTramerParams(tramers: Tramer[]): string {
  const qs = new URLSearchParams();
  for (const t of tramers.slice(0, MAX_URL_TRAMERS)) qs.append("t", `${t.date}:${t.amount}`);
  return qs.toString();
}
