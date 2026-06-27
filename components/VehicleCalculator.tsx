"use client";

import { useCallback, useEffect, useState } from "react";
import { TramerRows } from "@/components/TramerRows";
import { ResultCard } from "@/components/ResultCard";
import { ValueChart } from "@/components/ValueChart";
import {
  getPriceHistory,
  type Tramer,
  type CalcRequest,
  type CalcResult,
  type MonthPrice,
} from "@/lib/api";
import { useTramerCalculation } from "@/lib/useTramerCalculation";
import { trackCalculate } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

type BrandProp = { code: number; name: string; slug: string };
type ModelProp = { code: number; name: string; slug: string };

interface VehicleCalculatorProps {
  year: number;
  brand: BrandProp;
  model: ModelProp;
  priceHistory?: MonthPrice[];
}

export function VehicleCalculator({ year, brand, model, priceHistory }: VehicleCalculatorProps) {
  const [tramers, setTramers] = useState<Tramer[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const [history, setHistory] = useState<MonthPrice[]>(priceHistory ?? []);

  useEffect(() => {
    if (priceHistory && priceHistory.length > 0) return;
    let active = true;
    getPriceHistory(year, brand.slug, model.slug)
      .then((h) => active && setHistory(h))
      .catch(() => active && setHistory([]));
    return () => {
      active = false;
    };
  }, [year, brand.slug, model.slug, priceHistory]);

  const onTramersChange = useCallback((t: Tramer[]) => setTramers(t), []);

  const onResult = useCallback(
    (req: CalcRequest, res: CalcResult) => {
      if (req.tramers.length > 0) {
        trackCalculate(req, res, { brand: brand.name, model: model.name });
      }
    },
    [brand.name, model.name],
  );

  const { result, loading, error, recalc } = useTramerCalculation({
    ready: true,
    brandCode: brand.code,
    modelCode: model.code,
    year,
    tramers,
    onResult,
  });

  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 lg:items-start">
      {/* Girdiler */}
      <div className="space-y-5">
        <Card>
          <CardContent className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span aria-hidden="true">🛠️</span> Tramer kayıtları
              </div>
              <span className="text-xs text-muted-foreground">opsiyonel</span>
            </div>
            <TramerRows
              vehicleYear={year}
              onChange={onTramersChange}
              onRowCountChange={setRowCount}
            />
          </CardContent>
        </Card>

        {rowCount > 0 && (
          <Button
            onClick={recalc}
            disabled={loading}
            className="h-12 w-full text-base shadow-[0_6px_16px_rgba(30,58,95,0.18)]"
          >
            {loading ? "Hesaplanıyor…" : "Hesapla"}
          </Button>
        )}
      </div>

      {/* Çıktılar */}
      <div className="space-y-5">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {result && <ResultCard result={result} />}
        <ValueChart history={history} series={result?.monthly} />
      </div>
    </div>
  );
}
