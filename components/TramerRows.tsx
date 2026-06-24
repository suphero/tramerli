"use client";

import { useRef, useState } from "react";
import type { Tramer } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Row = { id: number; month: string; year: string; amount: string };

const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

const NOW_YEAR = 2026;
const YEARS = Array.from({ length: NOW_YEAR - 2005 + 1 }, (_, i) => NOW_YEAR - i);

const selectClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base";

function toTramers(rows: Row[]): Tramer[] {
  const out: Tramer[] = [];
  for (const r of rows) {
    const month = Number(r.month);
    const year = Number(r.year);
    const amount = Number(r.amount);
    if (!month || !year || !amount || amount <= 0) continue;
    out.push({
      date: `${year}-${String(month).padStart(2, "0")}-01`,
      amount,
    });
  }
  return out;
}

export function TramerRows({ onChange }: { onChange: (tramers: Tramer[]) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const nextId = useRef(0);

  function update(next: Row[]) {
    setRows(next);
    onChange(toTramers(next));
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
    <div className="space-y-4">
      {rows.length === 0 && (
        <p className="rounded-md border border-dashed border-border px-4 py-3.5 text-center text-sm text-muted-foreground">
          Tramer kaydınız yoksa boş bırakın — yine de güncel kasko değerini görürsünüz.
        </p>
      )}
      {rows.map((r, i) => (
        <div key={r.id} className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor={`ay-${i}`}>Ay</Label>
            <select
              id={`ay-${i}`}
              aria-label="Ay"
              className={selectClass}
              value={r.month}
              onChange={(e) => setField(i, "month", e.target.value)}
            >
              <option value="">Ay</option>
              {MONTHS.map((name, idx) => (
                <option key={idx} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`yil-${i}`}>Yıl</Label>
            <select
              id={`yil-${i}`}
              aria-label="Yıl"
              className={selectClass}
              value={r.year}
              onChange={(e) => setField(i, "year", e.target.value)}
            >
              <option value="">Yıl</option>
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`tutar-${i}`}>Tutar (₺)</Label>
            <Input
              id={`tutar-${i}`}
              aria-label="Tutar"
              type="number"
              inputMode="numeric"
              min={0}
              value={r.amount}
              onChange={(e) => setField(i, "amount", e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            aria-label="Tramer satırını sil"
            onClick={() => removeRow(i)}
          >
            Sil
          </Button>
        </div>
      ))}
      <Button type="button" variant="secondary" onClick={addRow}>
        + Tramer ekle
      </Button>
    </div>
  );
}
