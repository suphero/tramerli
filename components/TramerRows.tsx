"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Tramer } from "@/lib/api";
import { currentYear } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/NativeSelect";

type Row = { id: number; month: string; year: string; amount: string };

const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

const OLDEST_YEAR = 2005;

// Bir tramer kaydı araçtan eski olamaz: seçilebilir yılları araç yılıyla sınırla.
// Araç henüz seçilmediyse (null) tüm yılları göster.
function selectableYears(newest: number, vehicleYear: number | null): number[] {
  const oldest = Math.max(OLDEST_YEAR, vehicleYear ?? OLDEST_YEAR);
  return Array.from({ length: newest - oldest + 1 }, (_, i) => newest - i);
}

const neverChanges = () => () => {};

/** Seçilebilecek en yeni yıl. Sayfa cache'ten geldiği için hidrasyon önce sunucunun yılıyla
 *  çizer, hemen ardından tarayıcının yılına geçer. */
function useNewestYear(renderedYear: number | undefined, initial: Tramer[] | undefined): number {
  const year = useSyncExternalStore(neverChanges, () => currentYear(), () => renderedYear ?? currentYear());
  // Linkten gelen kayıtları sunucu süzdü: cihazın saati geri olsa da yılları listede kalır.
  return Math.max(year, ...(initial ?? []).map((t) => Number(t.date.slice(0, 4))));
}

function toTramers(rows: Row[], vehicleYear: number | null): Tramer[] {
  const out: Tramer[] = [];
  for (const r of rows) {
    const month = Number(r.month);
    const year = Number(r.year);
    const amount = Number(r.amount);
    if (!month || !year || !amount || amount <= 0) continue;
    // Güvenlik ağı: araç yılı sonradan yükseldiyse, ondan eski kalan kayıtları ele.
    if (vehicleYear !== null && year < vehicleYear) continue;
    out.push({
      date: `${year}-${String(month).padStart(2, "0")}-01`,
      amount,
    });
  }
  return out;
}

// Tramer[] → Row[] (t paramı hidrasyonu). Gün bilgisi ayın 1'ine düşer —
// UI zaten ay/yıl topladığından kayıp yok.
function rowsFromTramers(initial: Tramer[] | undefined): Row[] {
  if (!initial?.length) return [];
  return initial.map((t, i) => ({
    id: i,
    month: String(Number(t.date.slice(5, 7))),
    year: t.date.slice(0, 4),
    amount: String(t.amount),
  }));
}

/** Satırların bu kayıtlar için bildireceği liste: gün ayın 1'ine düşer, tutarı 0 olan
 *  ve araçtan eski kayıtlar elenir. */
export function tramersAsRows(tramers: Tramer[] | undefined, vehicleYear: number): Tramer[] {
  return toTramers(rowsFromTramers(tramers), vehicleYear);
}

export function TramerRows({
  vehicleYear,
  onChange,
  initial,
  renderedYear,
}: {
  vehicleYear: number | null;
  onChange: (tramers: Tramer[]) => void;
  initial?: Tramer[];
  /** Sunucunun bu HTML'i çizdiği yıl; `initial` ile birlikte sunucuda çizilen sayfa vermelidir. */
  renderedYear?: number;
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsFromTramers(initial));
  const nextId = useRef(initial?.length ?? 0);
  const years = selectableYears(useNewestYear(renderedYear, initial), vehicleYear);

  // Satırlar ya da araç yılı değiştikçe geçerli tramer listesini bildir.
  // Araç yılı yükselince ondan eski kalan kayıtlar otomatik düşer.
  // (onChange parent tarafında useCallback ile sabit tutuluyor.)
  useEffect(() => {
    onChange(toTramers(rows, vehicleYear));
  }, [rows, vehicleYear, onChange]);

  function update(next: Row[]) {
    setRows(next);
  }

  function addRow() {
    update([...rows, { id: nextId.current++, month: "", year: "", amount: "" }]);
  }

  function removeRow(i: number) {
    update(rows.filter((_, idx) => idx !== i));
  }

  function setField(i: number, key: keyof Row, value: string) {
    update(rows.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));
  }

  return (
    <div className="space-y-3">
      {rows.length === 0 && (
        <p className="rounded-[10px] border border-dashed border-border px-4 py-3.5 text-center text-sm text-muted-foreground">
          Tramer kaydınız yoksa boş bırakın — yine de güncel kasko değerini görürsünüz.
        </p>
      )}

      {rows.map((r, i) => (
        <div key={r.id} className="flex items-center gap-2">
          <NativeSelect
            aria-label="Ay"
            className="h-10 min-w-0 flex-1 text-sm"
            value={r.month}
            onChange={(e) => setField(i, "month", e.target.value)}
          >
            <option value="">Ay</option>
            {MONTHS.map((name, idx) => (
              <option key={idx} value={idx + 1}>
                {name}
              </option>
            ))}
          </NativeSelect>

          <NativeSelect
            aria-label="Yıl"
            className="h-10 min-w-0 flex-1 text-sm"
            value={years.some((y) => String(y) === r.year) ? r.year : ""}
            onChange={(e) => setField(i, "year", e.target.value)}
          >
            <option value="">Yıl</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </NativeSelect>

          <Input
            aria-label="Tutar"
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="₺ Tutar"
            className="h-10 min-w-0 flex-[1.3] rounded-[10px] text-sm"
            value={r.amount}
            onChange={(e) => setField(i, "amount", e.target.value)}
          />

          <button
            type="button"
            aria-label="Tramer satırını sil"
            onClick={() => removeRow(i)}
            className="shrink-0 rounded-md px-2 py-2 text-muted-foreground hover:text-destructive"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={addRow}
        className="flex h-11 w-full items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[#c9bfa8] text-sm font-semibold text-primary transition-colors hover:bg-secondary/60"
      >
        + Tramer ekle
      </button>
    </div>
  );
}
