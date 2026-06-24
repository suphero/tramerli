import type { CalcResult } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ResultCard({ result }: { result: CalcResult }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tramerli değer</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-3xl font-bold">{formatCurrency(result.tramerli_value)}</p>

        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Güncel kasko değeri</dt>
            <dd>{formatCurrency(result.current_price)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Toplam tramer oranı</dt>
            <dd>{formatPercent(result.total_ratio)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Güncel tramer tutarı</dt>
            <dd>{formatCurrency(result.current_tramer)}</dd>
          </div>
        </dl>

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
