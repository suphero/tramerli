"use client";

import { useCallback, useEffect, useState } from "react";
import { TramerRows, tramersAsRows } from "@/components/TramerRows";
import { ValuationCard } from "@/components/ValuationCard";
import { ChartSwitcher } from "@/components/ChartSwitcher";
import { ShareActions } from "@/components/ShareActions";
import {
  getPriceHistory,
  getFx,
  type Tramer,
  type CalcRequest,
  type CalcResult,
  type MonthPrice,
} from "@/lib/api";
import type { YearPrice } from "@/lib/depreciation";
import { useTramerCalculation } from "@/lib/useTramerCalculation";
import { trackCalculate } from "@/lib/analytics";
import { SHARE_KEY, serializeTramerParams } from "@/lib/share";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

type BrandProp = { code: number; name: string; slug: string };
type ModelProp = { code: number; name: string; slug: string };

export interface VehicleCalculatorProps {
  year: number;
  brand: BrandProp;
  model: ModelProp;
  priceHistory?: MonthPrice[];
  initialTramers?: Tramer[];
  yearPrices?: YearPrice[];
  fxByPeriod?: Record<string, number>;
  /** Sunucunun `initialTramers` ile hesapladığı sonuç; verilirse açılışta istek atılmaz. */
  initialResult?: CalcResult;
  /** Bkz. TramerRows. Ada hidrasyon yapmadığı için Blood sayfası vermez. */
  renderedYear?: number;
}

export function VehicleCalculator({ year, brand, model, priceHistory, initialTramers, yearPrices, fxByPeriod, initialResult, renderedYear }: VehicleCalculatorProps) {
  const [tramers, setTramers] = useState<Tramer[]>(() => tramersAsRows(initialTramers, year));
  const [history, setHistory] = useState<MonthPrice[]>(priceHistory ?? []);
  const [fx, setFx] = useState<Record<string, number>>(fxByPeriod ?? {});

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

  // Standalone /hesapla akışında sunucu fx'i geçmez (leaf'ten farklı olarak) —
  // burada client'tan çek. Leaf sayfası zaten dolu bir fxByPeriod verir, o zaman
  // bu effect no-op kalır (fail-soft: fx alınamazsa toggle basitçe görünmez).
  useEffect(() => {
    if (fxByPeriod && Object.keys(fxByPeriod).length > 0) return;
    let active = true;
    getFx()
      .then((m) => active && setFx(m))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fxByPeriod]);

  const onTramersChange = useCallback((t: Tramer[]) => setTramers(t), []);

  // URL'i tramer durumuyla senkron tut: "Linki kopyala" = adres çubuğu,
  // yenilemede sonuç kaybolmaz. (replaceState — history kirletilmez.)
  // Paylaşım anahtarı korunur: adres çubuğundan yeniden paylaşılınca da fiyatlı görsel çıksın.
  useEffect(() => {
    const shared = new URLSearchParams(window.location.search).has(SHARE_KEY);
    const qs = serializeTramerParams(tramers) || (shared ? `${SHARE_KEY}=1` : "");
    window.history.replaceState(null, "", `/hesapla/${year}/${brand.slug}/${model.slug}${qs ? `?${qs}` : ""}`);
  }, [tramers, year, brand.slug, model.slug]);

  const onResult = useCallback(
    (req: CalcRequest, res: CalcResult) => {
      if (req.tramers.length > 0) {
        trackCalculate(req, res, { brand: brand.name, model: model.name });
      }
    },
    [brand.name, model.name],
  );

  const { result, error } = useTramerCalculation({
    ready: true,
    brandCode: brand.code,
    modelCode: model.code,
    year,
    tramers,
    onResult,
    // Satırlara birebir taşınamayan kayıtlarda (ör. ayın 15'i) sunucunun sonucu
    // başka bir girdiye aittir; o zaman yeniden hesaplanır.
    initialResult:
      serializeTramerParams(tramers) === serializeTramerParams(initialTramers ?? []) ? initialResult : null,
  });

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 lg:items-start">
        {/* Sol üst: değerleme (araç + güncel değer) */}
        <ValuationCard
          vehicle={
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span aria-hidden="true">🚗</span> Aracınız
                </div>
                <p className="text-lg font-semibold tracking-tight text-foreground">
                  {year} {brand.name} {model.name}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <ShareActions
                  variant="icons"
                  year={year} brandSlug={brand.slug} modelSlug={model.slug}
                  brandName={brand.name} modelName={model.name} tramers={tramers}
                />
                <Button asChild variant="outline" size="sm">
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Next dışında, ada olarak da çalışır */}
                  <a href="/hesapla">değiştir</a>
                </Button>
              </div>
            </div>
          }
          result={result}
        />

        {/* Sağ üst: tramer kayıtları */}
        <Card>
          <CardContent className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span aria-hidden="true">🛠️</span> Tramer kayıtları
              </div>
              <span className="text-xs text-muted-foreground">opsiyonel</span>
            </div>
            <TramerRows vehicleYear={year} onChange={onTramersChange} initial={initialTramers} renderedYear={renderedYear} />
          </CardContent>
        </Card>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <ChartSwitcher history={history} series={result?.monthly} yearPrices={yearPrices} highlightYear={year} fxByPeriod={fx} />
    </>
  );
}
