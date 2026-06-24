"use client";

import { useEffect, useRef, useState } from "react";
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
  const [error, setError] = useState<string | null>(null);

  // Request-id guards to discard stale async resolutions (#3)
  const brandReqId = useRef(0);
  const modelReqId = useRef(0);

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
    setError(null);
    report({ brandCode: code, modelCode: null, year: null });
    if (code !== null) {
      // Increment request id; capture it for this invocation
      const reqId = ++brandReqId.current;
      try {
        const result = await getModels(code);
        // Only apply if this is still the latest brand request (#3)
        if (reqId === brandReqId.current) {
          setModels(result);
        }
      } catch {
        if (reqId === brandReqId.current) {
          setModels([]);
          setError("Modeller yüklenemedi. Lütfen tekrar deneyin.");
        }
      }
    }
  }

  async function onModel(value: string) {
    const code = value ? Number(value) : null;
    setModelCode(code);
    setYear(null);
    setYears([]);
    setError(null);
    report({ brandCode, modelCode: code, year: null });
    if (code !== null && brandCode !== null) {
      const reqId = ++modelReqId.current;
      try {
        const result = await getYears(brandCode, code);
        if (reqId === modelReqId.current) {
          setYears(result);
        }
      } catch {
        if (reqId === modelReqId.current) {
          setYears([]);
          setError("Yıllar yüklenemedi. Lütfen tekrar deneyin.");
        }
      }
    }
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
          aria-label="Marka"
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
          aria-label="Model"
          className={selectClass}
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
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="year">Yıl</Label>
        <select
          id="year"
          aria-label="Yıl"
          className={selectClass}
          value={year ?? ""}
          disabled={modelCode === null}
          onChange={(e) => onYear(e.target.value)}
        >
          <option value="">{modelCode === null ? "Önce model seçin" : "Yıl seçin"}</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
