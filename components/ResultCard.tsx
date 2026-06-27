import type { CalcResult } from "@/lib/api";
import {
  formatCurrency,
  formatPercent,
  formatPriceValidity,
  formatMonthYear,
  isPriceStale,
} from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ResultCard({ result }: { result: CalcResult }) {
  const stale = isPriceStale(result.price_valid_to, new Date());
  const hasTramer = result.total_ratio > 0;
  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {hasTramer ? "Aracınızın tramerli değeri" : "Güncel değer"}
            </p>
            <p className="text-4xl font-bold tracking-tight text-foreground tabular-nums">
              {formatCurrency(result.value_with_tramer)}
            </p>
            <p className="text-xs text-muted-foreground">
              {hasTramer ? "Tramer düşülmüş güncel piyasa değeri" : "Güncel piyasa değeri · TSB kasko"}
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-gold px-2 py-0.5 text-[11px] font-semibold text-gold-foreground">
            RESMÎ TSB
          </span>
        </div>

        {hasTramer && (
          <dl className="text-sm">
            <div className="flex justify-between gap-4 border-t border-border py-2">
              <dt className="text-muted-foreground">Tramersiz değeri</dt>
              <dd className="font-semibold tabular-nums">
                {formatCurrency(result.current_price)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-border py-2">
              <dt className="text-muted-foreground">
                Tramer etkisi ({formatPercent(result.total_ratio)})
              </dt>
              <dd className="font-semibold tabular-nums text-destructive">
                −{formatCurrency(result.current_tramer)}
              </dd>
            </div>
          </dl>
        )}

        {stale && (
          <Alert variant="destructive">
            <AlertDescription>
              Bu fiyat en güncel aya ait olmayabilir; sistemdeki en son veri{" "}
              {formatMonthYear(result.price_valid_from)} dönemine ait.
            </AlertDescription>
          </Alert>
        )}

        <div className="rounded-lg border border-border bg-muted/60 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">
            <span aria-hidden="true">⛨</span> Kaynak:{" "}
            <span className="font-semibold text-foreground">TSB Kasko Değer Listesi</span> ·{" "}
            {formatPriceValidity(result.price_valid_from, result.price_valid_to)}
          </p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            Bu bir tahmindir; referans değerdir, kesin değer için ekspertiz yaptırın.
          </p>
        </div>

        {result.warnings && result.warnings.length > 0 && (
          <Alert>
            <AlertDescription>
              <ul className="list-disc pl-4">
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
