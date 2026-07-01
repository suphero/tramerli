"use client";

import { useEffect, useRef, useState } from "react";
import { getYears, getBrands, getModels } from "@/lib/api";
import type { CatalogItem } from "@/lib/catalog";
import { slugMaps } from "@/lib/slug";
import { NativeSelect } from "@/components/NativeSelect";
import { SearchableSelect } from "@/components/SearchableSelect";

export type VehicleSelection = {
  brandCode: number | null;
  modelCode: number | null;
  year: number | null;
  brandSlug: string | null;
  modelSlug: string | null;
  brandName: string | null;
  modelName: string | null;
};

export function VehicleSelect({
  onChange,
}: {
  onChange: (sel: VehicleSelection) => void;
}) {
  const [years, setYears] = useState<number[]>([]);
  const [brands, setBrands] = useState<CatalogItem[]>([]);
  const [models, setModels] = useState<CatalogItem[]>([]);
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

  function emit(next: { year: number | null; brandCode: number | null; modelCode: number | null }) {
    const brand = brands.find((b) => b.code === next.brandCode);
    const model = models.find((m) => m.code === next.modelCode);
    onChange({
      ...next,
      brandSlug: brand?.slug ?? null,
      modelSlug: model?.slug ?? null,
      brandName: brand?.name ?? null,
      modelName: model?.name ?? null,
    });
  }

  async function onYear(value: string) {
    const y = value ? Number(value) : null;
    setYear(y);
    setBrandCode(null);
    setModelCode(null);
    setBrands([]);
    setModels([]);
    setError(null);
    emit({ year: y, brandCode: null, modelCode: null });
    if (y !== null) {
      const reqId = ++yearReqId.current;
      try {
        const raw = await getBrands(y);
        const { slugByCode } = slugMaps(raw);
        const result: CatalogItem[] = raw.map((b) => ({ code: b.code, name: b.name, slug: slugByCode.get(b.code)! }));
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
    emit({ year, brandCode: code, modelCode: null });
    if (code !== null && year !== null) {
      const brand = brands.find((b) => b.code === code);
      if (brand) {
        const reqId = ++brandReqId.current;
        try {
          const raw = await getModels(year, brand.code);
          const { slugByCode } = slugMaps(raw);
          const result: CatalogItem[] = raw.map((m) => ({ code: m.code, name: m.name, slug: slugByCode.get(m.code)! }));
          if (reqId === brandReqId.current) setModels(result);
        } catch {
          if (reqId === brandReqId.current) {
            setModels([]);
            setError("Modeller yüklenemedi. Lütfen tekrar deneyin.");
          }
        }
      }
    }
  }

  function onModel(value: string) {
    const code = value ? Number(value) : null;
    setModelCode(code);
    emit({ year, brandCode, modelCode: code });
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

      <SearchableSelect
        ariaLabel="Marka"
        options={brands}
        value={brandCode}
        disabled={year === null}
        placeholder={year === null ? "Önce yıl seçin" : "Marka seçin"}
        searchPlaceholder="Marka ara…"
        onChange={(code) => onBrand(code === null ? "" : String(code))}
      />

      <SearchableSelect
        ariaLabel="Model"
        options={models}
        value={modelCode}
        disabled={brandCode === null}
        placeholder={brandCode === null ? "Önce marka seçin" : "Model seçin"}
        searchPlaceholder="Model ara…"
        onChange={(code) => onModel(code === null ? "" : String(code))}
      />

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
