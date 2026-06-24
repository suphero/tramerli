"use client";

import { useState } from "react";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";
import { TramerRows } from "@/components/TramerRows";
import { ResultCard } from "@/components/ResultCard";
import { calculate, type Tramer, type CalcResult } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function Page() {
  const [vehicle, setVehicle] = useState<VehicleSelection>({
    brandCode: null,
    modelCode: null,
    year: null,
  });
  const [tramers, setTramers] = useState<Tramer[]>([]);
  const [result, setResult] = useState<CalcResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready =
    vehicle.brandCode !== null &&
    vehicle.modelCode !== null &&
    vehicle.year !== null;

  async function onCalculate() {
    if (!ready) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await calculate({
        brand_code: vehicle.brandCode!,
        model_code: vehicle.modelCode!,
        year: vehicle.year!,
        tramers,
      });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bir hata oluştu");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl space-y-8 p-4 sm:p-6">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl font-bold tracking-tight text-[#152b46]">
          Aracınız ne eder?
        </h1>
        <p className="text-sm text-muted-foreground">
          Aracınızı seçin, varsa tramer kayıtlarınızı ekleyin.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          1 · Aracınız
        </h2>
        <VehicleSelect
          onChange={(v) => {
            setVehicle(v);
            setResult(null);
            setError(null);
          }}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          2 · Tramer kayıtları{" "}
          <span className="normal-case tracking-normal text-muted-foreground/70">
            · opsiyonel
          </span>
        </h2>
        <TramerRows
          onChange={(t) => {
            setTramers(t);
            setResult(null);
          }}
        />
      </section>

      <div>
        <Button onClick={onCalculate} disabled={!ready || loading} className="w-full">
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
    </main>
  );
}
