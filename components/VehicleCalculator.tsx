"use client";

import { useCallback, useState } from "react";
import { TramerRows } from "@/components/TramerRows";
import { ResultCard } from "@/components/ResultCard";
import { calculate, type Tramer, type CalcResult, type CalcRequest } from "@/lib/api";
import { trackCalculate } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

type BrandProp = { code: number; name: string };
type ModelProp = { code: number; name: string };

interface VehicleCalculatorProps {
  year: number;
  brand: BrandProp;
  model: ModelProp;
}

export function VehicleCalculator({ year, brand, model }: VehicleCalculatorProps) {
  const [tramers, setTramers] = useState<Tramer[]>([]);
  const [result, setResult] = useState<CalcResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onTramersChange = useCallback((t: Tramer[]) => {
    setTramers(t);
    setResult(null);
  }, []);

  async function onCalculate() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const req: CalcRequest = {
        brand_code: brand.code,
        model_code: model.code,
        year,
        tramers,
      };
      const res = await calculate(req);
      setResult(res);
      trackCalculate(req, res, { brand: brand.name, model: model.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bir hata oluştu");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <span aria-hidden="true">🛠️</span> Tramer kayıtları
            </div>
            <span className="text-xs text-muted-foreground">opsiyonel</span>
          </div>
          <TramerRows vehicleYear={year} onChange={onTramersChange} />
        </CardContent>
      </Card>

      <div>
        <Button
          onClick={onCalculate}
          disabled={loading}
          className="h-12 w-full text-base shadow-[0_6px_16px_rgba(30,58,95,0.18)]"
        >
          {loading ? "Hesaplanıyor…" : "Hesapla"}
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {result && <ResultCard result={result} />}
    </div>
  );
}
