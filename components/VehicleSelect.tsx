"use client";

import { useEffect, useRef, useState } from "react";
import { getYears, getBrands, getModels, type Brand, type Model } from "@/lib/api";
import { NativeSelect } from "@/components/NativeSelect";

export type VehicleSelection = {
  brandCode: number | null;
  modelCode: number | null;
  year: number | null;
};

export function VehicleSelect({
  onChange,
}: {
  onChange: (sel: VehicleSelection) => void;
}) {
  const [years, setYears] = useState<number[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [brandCode, setBrandCode] = useState<number | null>(null);
  const [modelCode, setModelCode] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Request-id guards to discard stale async resolutions.
  const yearReqId = useRef(0);
  const brandReqId = useRef(0);

  useEffect(() => {
    getYears().then(setYears).catch(() => setYears([]));
  }, []);

  async function onYear(value: string) {
    const y = value ? Number(value) : null;
    setYear(y);
    setBrandCode(null);
    setModelCode(null);
    setBrands([]);
    setModels([]);
    setError(null);
    onChange({ brandCode: null, modelCode: null, year: y });
    if (y !== null) {
      const reqId = ++yearReqId.current;
      try {
        const result = await getBrands(y);
        if (reqId === yearReqId.current) setBrands(result);
      } catch {
        if (reqId === yearReqId.current) {
          setBrands([]);
          setError("Markalar yüklenemedi. Lütfen tekrar deneyin.");
        }
      }
    }
  }

  async function onBrand(value: string) {
    const code = value ? Number(value) : null;
    setBrandCode(code);
    setModelCode(null);
    setModels([]);
    setError(null);
    onChange({ brandCode: code, modelCode: null, year });
    if (code !== null && year !== null) {
      const reqId = ++brandReqId.current;
      try {
        const result = await getModels(year, code);
        if (reqId === brandReqId.current) setModels(result);
      } catch {
        if (reqId === brandReqId.current) {
          setModels([]);
          setError("Modeller yüklenemedi. Lütfen tekrar deneyin.");
        }
      }
    }
  }

  function onModel(value: string) {
    const code = value ? Number(value) : null;
    setModelCode(code);
    onChange({ brandCode, modelCode: code, year });
  }

  return (
    <div className="space-y-2.5">
      <NativeSelect
        aria-label="Yıl"
        value={year ?? ""}
        onChange={(e) => onYear(e.target.value)}
      >
        <option value="">Yıl seçin</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </NativeSelect>

      <NativeSelect
        aria-label="Marka"
        value={brandCode ?? ""}
        disabled={year === null}
        onChange={(e) => onBrand(e.target.value)}
      >
        <option value="">{year === null ? "Önce yıl seçin" : "Marka seçin"}</option>
        {brands.map((b) => (
          <option key={b.code} value={b.code}>
            {b.name}
          </option>
        ))}
      </NativeSelect>

      <NativeSelect
        aria-label="Model"
        value={modelCode ?? ""}
        disabled={brandCode === null}
        onChange={(e) => onModel(e.target.value)}
      >
        <option value="">{brandCode === null ? "Önce marka seçin" : "Model seçin"}</option>
        {models.map((m) => (
          <option key={m.code} value={m.code}>
            {m.name}
          </option>
        ))}
      </NativeSelect>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
