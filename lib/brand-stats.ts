// Saf özetleyici: brandStatsSnapshot satırlarını (son 2 dönem, tüm markalar)
// sayfanın/hub kartının ihtiyaç duyduğu şekle çevirir — D1'e dokunmaz, testte
// D1 kurulumu gerekmez (bkz. lib/stats.ts summarizeStats aynı ailede).
//
// v1.1 (spec "v1.1 Revizyonu" madde 1): İSİM-ANAHTARLI. Statik lib/tuik-brand-names.ts
// silindi — brand_name artık VERİDEN gelir ve dedup/eşleştirme anahtarı `code` değil
// `name`. Taban liste de artık statik 56 marka değil: snapshot'taki (son İKİ dönem)
// TÜM gerçek marka adlarının birleşimi — bir markanın yalnız önceki dönemde satırı
// varsa (bu ay 0) yine tabana girer (gerçek −%100 MoM sinyali korunur).
//
// v1.1 madde 2 (rev2, 2026-07-04): "Diğer"in TÜİK'in kendi toplulaştırma etiketi (_O)
// olduğu doğrulanınca kullanıcı v1 davranışına dönülmesini istedi — "Diğer" brandRows'a
// yine girmez (otherRow ayrı alanda), ama ekran onu en sonda ayrık satır olarak GÖSTERİR.
// Değeri bütünlük toplamına (Σ+Diğer==_T) dahildir; pay paydası her zaman _T'dir.
// 0-satır kuralından MUAFTIR: son dönemde satırı varsa değeri 0 olsa da üretilir.
//
// v1.1 madde 3: 0-satır kuralı. brandRows yalnız `value > 0 VEYA prev > 0` olan
// markaları içerir — her iki dönemde de 0/yok olan marka tabana hiç girmez (56
// sabit-satır pini kaldırıldı, satır sayısı dinamik). Bir markanın önceki dönemde
// değeri olup bu dönem satırsız (0'a düşmüş) olması GÖRÜNÜR kalır — gerçek −%100
// sinyalidir ve bilerek korunur.
import type { BrandStatRow } from "@/lib/db";

const TOTAL_NAME = "Toplam";
const OTHER_NAME = "Diğer";

// Eksiksizlik güvencesi (spec): Σ(markalar) + Diğer, _T'den >%1 sapıyorsa pay
// kolonu o dönem için tamamen gizlenir — yanlış yüzde göstermektense susar
// (ProvinceSection'daki likidite/kayıt "dönem uyuşmazsa gizle" kuralıyla aynı aile).
const INTEGRITY_TOLERANCE = 0.01;

// `code` her zaman non-null string (page.tsx `key={r.code}` React key olarak kullanır) —
// D1'den code gelmezse (nadiren, tarihsel/eksik veri) name'e düşer, tıpkı eski
// brandName()'in bilinmeyen kod için kodu döndürmesi gibi bir dürüstlük deseni.
export type RankedBrandRow = { code: string; name: string; value: number; mom: number | null };

export type BrandStatsSummary = {
  period: number;
  total: number | null;
  totalMom: number | null;
  /** Son İKİ dönemde (snapshot) görülen gerçek marka adları — Toplam/Diğer HARİÇ,
   *  0-satır kuralıyla filtrelenmiş (value>0 VEYA prev>0 — v1.1 madde 3), value DESC.
   *  Yalnız önceki dönemde satırı olup bu dönem satırsız kalan marka 0 ile temsil
   *  edilir (gerçek düşüş sinyali korunur — bkz. modül dokümanı). */
  brandRows: RankedBrandRow[];
  /** "Diğer" — akışta yoksa null. Ekran (v1.1 madde 2 rev2) onu tablonun en sonunda
   *  ayrık, sıra numarasız satır olarak gösterir; 0-satır kuralından muaftır. */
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
  const prevByName = new Map(
    rows.filter((r) => r.period === prevMonth(period)).map((r) => [r.name, r.value])
  );

  const momFor = (name: string, value: number): number | null => {
    const prev = prevByName.get(name);
    return prev !== undefined && prev > 0 ? value / prev - 1 : null;
  };

  const toRanked = (r: BrandStatRow): RankedBrandRow => ({
    code: r.code ?? r.name,
    name: r.name,
    value: r.value,
    mom: momFor(r.name, r.value),
  });

  const totalRow = latestRows.find((r) => r.name === TOTAL_NAME);
  const total = totalRow ? totalRow.value : null;
  const totalMom = totalRow ? momFor(totalRow.name, totalRow.value) : null;

  // Taban: isim-anahtarlı birleşim (bkz. modül dokümanı) — Toplam/Diğer hariç, en
  // güncel görülen `code` tercih edilir (yalnız önceki dönemde varsa o dönemin kodu).
  const latestByName = new Map(latestRows.map((r) => [r.name, r]));
  const codeByName = new Map<string, string | null>();
  for (const r of rows) {
    if (r.name === TOTAL_NAME || r.name === OTHER_NAME) continue;
    if (!codeByName.has(r.name) || r.period === period) codeByName.set(r.name, r.code);
  }
  const baseNames = [...codeByName.keys()].sort((a, b) => a.localeCompare(b, "tr"));

  // 0-satır kuralı (v1.1 madde 3): value>0 VEYA prev>0 olmayan (her iki dönemde de
  // 0/yok) marka tabana hiç girmez — bkz. modül dokümanı.
  const brandRows = baseNames
    .filter((name) => {
      const value = latestByName.get(name)?.value ?? 0;
      const prev = prevByName.get(name) ?? 0;
      return value > 0 || prev > 0;
    })
    .map((name) => {
      const value = latestByName.get(name)?.value ?? 0;
      return { code: codeByName.get(name) ?? name, name, value, mom: momFor(name, value) };
    })
    .sort((a, b) => b.value - a.value);

  const otherSrc = latestRows.find((r) => r.name === OTHER_NAME);
  const otherRow = otherSrc ? toRanked(otherSrc) : null;

  // 0-dolgu tabanı yüzünden brandRows asla boş değil (snapshot'ta en az bir gerçek
  // marka varsa) — lider yalnız gerçek kayıt varsa anlamlı (0'lı lider /bul kartında
  // yanıltıcı olurdu).
  const leader = brandRows[0] && brandRows[0].value > 0 ? brandRows[0] : null;

  let showShare = false;
  if (total !== null && total > 0) {
    const rowSum = brandRows.reduce((sum, r) => sum + r.value, 0) + (otherRow?.value ?? 0);
    const deviation = Math.abs(rowSum - total) / total;
    showShare = deviation <= INTEGRITY_TOLERANCE;
    if (!showShare) {
      console.warn(
        `[markaya-gore-kayit] bütünlük sapması >%1 — period=${period} toplam(Toplam)=${total} satır toplamı=${rowSum} sapma=${(deviation * 100).toFixed(2)}%`
      );
    }
  }

  return { period, total, totalMom, brandRows, otherRow, leader, showShare };
}
