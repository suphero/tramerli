// Saf özetleyici: brandStatsSnapshot satırlarını (son 2 dönem, tüm markalar)
// sayfanın/hub kartının ihtiyaç duyduğu şekle çevirir — D1'e dokunmaz, testte
// D1 kurulumu gerekmez (bkz. lib/stats.ts summarizeStats aynı ailede).
import type { BrandStatRow } from "@/lib/db";
import { brandName, TUIK_BRAND_NAMES } from "@/lib/tuik-brand-names";

const TOTAL_CODE = "_T";
const OTHER_CODE = "_O";

// Eksiksizlik güvencesi (spec): Σ(markalar) + Diğer, _T'den >%1 sapıyorsa pay
// kolonu o dönem için tamamen gizlenir — yanlış yüzde göstermektense susar
// (ProvinceSection'daki likidite/kayıt "dönem uyuşmazsa gizle" kuralıyla aynı aile).
const INTEGRITY_TOLERANCE = 0.01;

export type RankedBrandRow = { code: string; name: string; value: number; mom: number | null };

export type BrandStatsSummary = {
  period: number;
  total: number | null;
  totalMom: number | null;
  /** Her zaman TUIK_BRAND_NAMES'in 56 gerçek markası (∪ snapshot'taki bilinmeyen
   *  kodlar), value DESC — _T ve _O HARİÇ. Snapshot'ta satırı olmayan marka 0
   *  ile temsil edilir: TÜİK yalnız kaydı yapılan markaları yayımlar, 0-kayıt
   *  ay "eksik veri" değil gerçek 0'dır (kontrolör doğrulaması: Σ+_O == _T tam). */
  brandRows: RankedBrandRow[];
  /** "_O" (Diğer) — akışta yoksa null. */
  otherRow: RankedBrandRow | null;
  /** brandRows[0] — o ay hiç kaydı olan gerçek marka yoksa null. */
  leader: RankedBrandRow | null;
  /** %1 bütünlük kuralı geçtiyse true — false ise pay kolonu render edilmemeli. */
  showShare: boolean;
};

/** period YYYYMM'de bir ay geri gider (Ocak → önceki yıl Aralık) — lib/stats.ts'in eşi. */
function prevMonth(period: number): number {
  return period % 100 === 1 ? period - 100 + 11 : period - 1;
}

export function summarizeBrandStats(rows: BrandStatRow[]): BrandStatsSummary | null {
  if (rows.length === 0) return null;

  const period = Math.max(...rows.map((r) => r.period));
  const latestRows = rows.filter((r) => r.period === period);
  const prevByCode = new Map(
    rows.filter((r) => r.period === prevMonth(period)).map((r) => [r.code, r.value])
  );

  const momFor = (code: string, value: number): number | null => {
    const prev = prevByCode.get(code);
    return prev !== undefined && prev > 0 ? value / prev - 1 : null;
  };

  const toRanked = (r: BrandStatRow): RankedBrandRow => ({
    code: r.code,
    name: brandName(r.code),
    value: r.value,
    mom: momFor(r.code, r.value),
  });

  const totalRow = latestRows.find((r) => r.code === TOTAL_CODE);
  const total = totalRow ? totalRow.value : null;
  const totalMom = totalRow ? momFor(totalRow.code, totalRow.value) : null;

  // Satır tabanı: statik listenin 56 gerçek markası ∪ snapshot'taki bilinmeyen
  // kodlar (TÜİK yeni marka eklerse satır elenmez). Snapshot'ta olmayan marka
  // value=0 alır; MoM önceki dönemden gelir — önceki ayda değeri varsa gerçek
  // −%100 düşüş, o da yoksa null ("—"). 0'lılar value DESC ile doğal dibe iner
  // (sort stabil, taban alfabetik olduğundan eşit değerler ada göre kalır).
  const latestByCode = new Map(latestRows.map((r) => [r.code, r.value]));
  const baseCodes = TUIK_BRAND_NAMES
    .filter((b) => b.code !== TOTAL_CODE && b.code !== OTHER_CODE)
    .map((b) => b.code);
  const known = new Set(baseCodes);
  for (const r of latestRows) {
    if (r.code !== TOTAL_CODE && r.code !== OTHER_CODE && !known.has(r.code)) {
      known.add(r.code);
      baseCodes.push(r.code);
    }
  }
  const brandRows = baseCodes
    .map((code) => {
      const value = latestByCode.get(code) ?? 0;
      return { code, name: brandName(code), value, mom: momFor(code, value) };
    })
    .sort((a, b) => b.value - a.value);

  const otherSrc = latestRows.find((r) => r.code === OTHER_CODE);
  const otherRow = otherSrc ? toRanked(otherSrc) : null;

  // 0-dolgu tabanı yüzünden brandRows asla boş değil — lider yalnız gerçek
  // kayıt varsa anlamlı (0'lı lider /bul kartında yanıltıcı olurdu).
  const leader = brandRows[0] && brandRows[0].value > 0 ? brandRows[0] : null;

  let showShare = false;
  if (total !== null && total > 0) {
    const rowSum = brandRows.reduce((sum, r) => sum + r.value, 0) + (otherRow?.value ?? 0);
    const deviation = Math.abs(rowSum - total) / total;
    showShare = deviation <= INTEGRITY_TOLERANCE;
    if (!showShare) {
      console.warn(
        `[markaya-gore-kayit] bütünlük sapması >%1 — period=${period} toplam(_T)=${total} satır toplamı=${rowSum} sapma=${(deviation * 100).toFixed(2)}%`
      );
    }
  }

  return { period, total, totalMom, brandRows, otherRow, leader, showShare };
}
