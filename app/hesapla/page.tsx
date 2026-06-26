"use client";

import { useCallback, useEffect, useState } from "react";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";
import { TramerRows } from "@/components/TramerRows";
import { ResultCard } from "@/components/ResultCard";
import { calculate, getPriceHistory, type Tramer, type CalcResult, type CalcRequest, type MonthPrice } from "@/lib/api";
import { ValueChart } from "@/components/ValueChart";
import { trackCalculate } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function Page() {
  const [vehicle, setVehicle] = useState<VehicleSelection>({
    brandCode: null,
    modelCode: null,
    year: null,
    brandSlug: null,
    modelSlug: null,
    brandName: null,
    modelName: null,
  });

  useEffect(() => {
    const { year, brandSlug, modelSlug } = vehicle;
    if (year && brandSlug && modelSlug) {
      window.history.replaceState(null, "", `/hesapla/${year}/${brandSlug}/${modelSlug}`);
    } else if (window.location.pathname !== "/hesapla") {
      window.history.replaceState(null, "", "/hesapla");
    }
  }, [vehicle]);
  const [history, setHistory] = useState<MonthPrice[]>([]);

  useEffect(() => {
    const { year, brandSlug, modelSlug } = vehicle;
    if (year && brandSlug && modelSlug) {
      let active = true;
      getPriceHistory(year, brandSlug, modelSlug)
        .then((h) => active && setHistory(h))
        .catch(() => active && setHistory([]));
      return () => { active = false; };
    }
    setHistory([]);
  }, [vehicle]);

  const [tramers, setTramers] = useState<Tramer[]>([]);
  const [result, setResult] = useState<CalcResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready =
    vehicle.brandCode !== null &&
    vehicle.modelCode !== null &&
    vehicle.year !== null;

  const onTramersChange = useCallback((t: Tramer[]) => {
    setTramers(t);
    setResult(null);
  }, []);

  async function onCalculate() {
    if (!ready) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const req: CalcRequest = {
        brand_code: vehicle.brandCode!,
        model_code: vehicle.modelCode!,
        year: vehicle.year!,
        tramers,
      };
      const res = await calculate(req);
      setResult(res);
      trackCalculate(req, res, { brand: vehicle.brandName, model: vehicle.modelName });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bir hata oluştu");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl space-y-5 p-4 sm:p-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Aracınız kaç para eder?
        </h1>
        <p className="text-sm text-muted-foreground">
          Aracınızı seçin, varsa tramer oranınızı ekleyin.
        </p>
      </header>

      <Card>
        <CardContent className="space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <span aria-hidden="true">🚗</span> Aracınız
          </div>
          <VehicleSelect
            onChange={(v) => {
              setVehicle(v);
              setResult(null);
              setError(null);
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <span aria-hidden="true">🛠️</span> Tramer kayıtları
            </div>
            <span className="text-xs text-muted-foreground">opsiyonel</span>
          </div>
          <TramerRows vehicleYear={vehicle.year} onChange={onTramersChange} />
        </CardContent>
      </Card>

      <div>
        <Button
          onClick={onCalculate}
          disabled={!ready || loading}
          className="h-12 w-full text-base shadow-[0_6px_16px_rgba(30,58,95,0.18)]"
        >
          {loading ? "Hesaplanıyor…" : "Hesapla"}
        </Button>
        {!ready && (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Önce aracınızı seçin
          </p>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {result && <ResultCard result={result} />}
      <ValueChart history={history} series={result?.monthly} />
    </main>
  );
}
