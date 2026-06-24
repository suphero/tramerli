import type { CalcResult } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ResultCard({ result }: { result: CalcResult }) {
  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Aracınızın tramerli değeri
          </p>
          <p className="font-serif text-4xl font-bold text-primary tracking-tight">
            {formatCurrency(result.tramerli_value)}
          </p>
          <p className="text-xs text-muted-foreground">
            Tramer etkisi düşülmüş güncel değer
          </p>
        </div>

        <dl className="text-sm">
          <div className="flex justify-between border-t border-border py-1.5">
            <dt className="text-muted-foreground">Tramersiz kasko değeri</dt>
            <dd className="font-semibold">{formatCurrency(result.current_price)}</dd>
          </div>
          <div className="flex justify-between border-t border-border py-1.5">
            <dt className="text-muted-foreground">Toplam tramer oranı</dt>
            <dd className="font-semibold text-accent-foreground">
              {formatPercent(result.total_ratio)}
            </dd>
          </div>
          <div className="flex justify-between border-t border-border py-1.5">
            <dt className="text-muted-foreground">Düşülen tramer tutarı</dt>
            <dd className="font-semibold">{formatCurrency(result.current_tramer)}</dd>
          </div>
        </dl>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Referans değerdir; aracın durumu ve pazarlığa göre piyasa fiyatı değişebilir.
        </p>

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
