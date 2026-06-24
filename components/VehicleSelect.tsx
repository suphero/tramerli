"use client";

import { useEffect, useState } from "react";
import { getBrands, getModels, getYears, type Brand, type Model } from "@/lib/api";
import { Label } from "@/components/ui/label";

export type VehicleSelection = {
  brandCode: number | null;
  modelCode: number | null;
  year: number | null;
};

const selectClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base disabled:opacity-50";

export function VehicleSelect({
  onChange,
}: {
  onChange: (sel: VehicleSelection) => void;
}) {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [brandCode, setBrandCode] = useState<number | null>(null);
  const [modelCode, setModelCode] = useState<number | null>(null);
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    getBrands().then(setBrands).catch(() => setBrands([]));
  }, []);

  function report(next: VehicleSelection) {
    onChange(next);
  }

  async function onBrand(value: string) {
    const code = value ? Number(value) : null;
    setBrandCode(code);
    setModelCode(null);
    setYear(null);
    setModels([]);
    setYears([]);
    report({ brandCode: code, modelCode: null, year: null });
    if (code !== null) setModels(await getModels(code));
  }

  async function onModel(value: string) {
    const code = value ? Number(value) : null;
    setModelCode(code);
    setYear(null);
    setYears([]);
    report({ brandCode, modelCode: code, year: null });
    if (code !== null && brandCode !== null) setYears(await getYears(brandCode, code));
  }

  function onYear(value: string) {
    const y = value ? Number(value) : null;
    setYear(y);
    report({ brandCode, modelCode, year: y });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="brand">Marka</Label>
        <select
          id="brand"
          className={selectClass}
          value={brandCode ?? ""}
          onChange={(e) => onBrand(e.target.value)}
        >
          <option value="">Marka seçin</option>
          {brands.map((b) => (
            <option key={b.code} value={b.code}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="model">Model</Label>
        <select
          id="model"
          className={selectClass}
          value={modelCode ?? ""}
          disabled={brandCode === null}
          onChange={(e) => onModel(e.target.value)}
        >
          <option value="">Model seçin</option>
          {models.map((m) => (
            <option key={m.code} value={m.code}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="year">Yıl</Label>
        <select
          id="year"
          className={selectClass}
          value={year ?? ""}
          disabled={modelCode === null}
          onChange={(e) => onYear(e.target.value)}
        >
          <option value="">Yıl seçin</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
