"use client";

import { useCallback, useEffect, useState } from "react";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";
import { TramerRows } from "@/components/TramerRows";
import { ResultCard } from "@/components/ResultCard";
import { ValueChart } from "@/components/ValueChart";
import { getPriceHistory, type Tramer, type CalcRequest, type CalcResult, type MonthPrice } from "@/lib/api";
import { useTramerCalculation } from "@/lib/useTramerCalculation";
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
    if (!(year && brandSlug && modelSlug)) return;
    let active = true;
    getPriceHistory(year, brandSlug, modelSlug)
      .then((h) => active && setHistory(h))
      .catch(() => active && setHistory([]));
    return () => {
      active = false;
    };
  }, [vehicle]);

  const [tramers, setTramers] = useState<Tramer[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const onTramersChange = useCallback((t: Tramer[]) => setTramers(t), []);

  const ready =
    vehicle.brandCode !== null && vehicle.modelCode !== null && vehicle.year !== null;

  const onResult = useCallback(
    (req: CalcRequest, res: CalcResult) => {
      if (req.tramers.length > 0) {
        trackCalculate(req, res, { brand: vehicle.brandName, model: vehicle.modelName });
      }
    },
    [vehicle.brandName, vehicle.modelName],
  );

  const { result, loading, error, recalc } = useTramerCalculation({
    ready,
    brandCode: vehicle.brandCode,
    modelCode: vehicle.modelCode,
    year: vehicle.year,
    tramers,
    onResult,
  });

  return (
    <main className="mx-auto w-full max-w-xl lg:max-w-4xl p-4 sm:p-6">
      <header className="mb-5 space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Aracınız kaç para eder?
        </h1>
        <p className="text-sm text-muted-foreground">
          Aracınızı seçin, varsa tramer oranınızı ekleyin.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 lg:items-start">
        {/* Girdiler */}
        <div className="space-y-5">
          <Card>
            <CardContent className="space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span aria-hidden="true">🚗</span> Aracınız
              </div>
              <VehicleSelect
                onChange={(v) => setVehicle(v)}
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
              <TramerRows
                vehicleYear={vehicle.year}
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
          {ready ? (
            <ValueChart history={history} series={result?.monthly} />
          ) : (
            <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Aracınızı seçin — değer ve grafik burada görünecek.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
