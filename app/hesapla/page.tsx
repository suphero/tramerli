"use client";

import { useCallback, useEffect, useState } from "react";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";
import { TramerRows } from "@/components/TramerRows";
import { ValuationCard } from "@/components/ValuationCard";
import { ValueChart } from "@/components/ValueChart";
import { ShareActions } from "@/components/ShareActions";
import { getPriceHistory, type Tramer, type CalcRequest, type CalcResult, type MonthPrice } from "@/lib/api";
import { useTramerCalculation } from "@/lib/useTramerCalculation";
import { trackCalculate } from "@/lib/analytics";
import { serializeTramerParams } from "@/lib/share";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

const EMPTY_VEHICLE: VehicleSelection = {
  brandCode: null,
  modelCode: null,
  year: null,
  brandSlug: null,
  modelSlug: null,
  brandName: null,
  modelName: null,
};

export default function Page() {
  const [vehicle, setVehicle] = useState<VehicleSelection>(EMPTY_VEHICLE);
  const [tramers, setTramers] = useState<Tramer[]>([]);
  const onTramersChange = useCallback((t: Tramer[]) => setTramers(t), []);

  useEffect(() => {
    const { year, brandSlug, modelSlug } = vehicle;
    if (year && brandSlug && modelSlug) {
      const qs = serializeTramerParams(tramers);
      window.history.replaceState(null, "", `/hesapla/${year}/${brandSlug}/${modelSlug}${qs ? `?${qs}` : ""}`);
    } else if (window.location.pathname !== "/hesapla") {
      window.history.replaceState(null, "", "/hesapla");
    }
  }, [vehicle, tramers]);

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

  const { result, error } = useTramerCalculation({
    ready,
    brandCode: vehicle.brandCode,
    modelCode: vehicle.modelCode,
    year: vehicle.year,
    tramers,
    onResult,
  });

  // Araç seçilince dropdownlar gizlenir, yerine sadeleşmiş araç adı + değer gelir.
  // "değiştir" aracı sıfırlayarak seçiciyi geri getirir.
  const vehicleHeader = ready ? (
    <div className="flex items-start justify-between gap-2">
      <div className="space-y-0.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span aria-hidden="true">🚗</span> Aracınız
        </div>
        <p className="text-lg font-semibold tracking-tight text-foreground">
          {vehicle.year} {vehicle.brandName} {vehicle.modelName}
        </p>
      </div>
      <div className="flex items-center gap-1">
        {vehicle.brandSlug && vehicle.modelSlug && (
          <ShareActions
            variant="icons"
            year={vehicle.year!} brandSlug={vehicle.brandSlug} modelSlug={vehicle.modelSlug}
            brandName={vehicle.brandName} modelName={vehicle.modelName} tramers={tramers}
          />
        )}
        <Button variant="outline" size="sm" onClick={() => setVehicle(EMPTY_VEHICLE)}>
          değiştir
        </Button>
      </div>
    </div>
  ) : (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <span aria-hidden="true">🚗</span> Aracınız
      </div>
      <VehicleSelect onChange={setVehicle} />
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-xl lg:max-w-4xl p-4 sm:p-6">
      <header className="mb-5 space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Aracınız kaç para eder?
        </h1>
        {!ready && (
          <p className="text-sm text-muted-foreground">
            Aracınızı seçin, varsa tramer oranınızı ekleyin.
          </p>
        )}
      </header>

      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 lg:items-start">
        {/* Sol üst: değerleme (araç + güncel değer) */}
        <ValuationCard
          vehicle={vehicleHeader}
          result={result}
        />

        {/* Sağ üst: tramer kayıtları — yalnızca araç seçildikten sonra. */}
        {ready && (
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
        )}
      </div>

      {error && (
        <Alert variant="destructive" className="mt-5">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {ready && <ValueChart history={history} series={result?.monthly} />}
    </main>
  );
}
