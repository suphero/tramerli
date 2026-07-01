import type { ReactNode } from "react";
import type { CalcResult } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { ResultCardBody } from "@/components/ResultCard";

/**
 * Birleşik "değerleme" kartı: üstte araç başlığı (boş sayfada seçici ya da
 * sadeleşmiş araç adı; araç sayfasında sabit araç adı), altında güncel değer +
 * tramer dökümü. Sol üst köşede tek kart olarak durur.
 */
export function ValuationCard({
  vehicle,
  result,
  actions,
}: {
  vehicle: ReactNode;
  result: CalcResult | null;
  actions?: ReactNode;
}) {
  return (
    // overflow-visible: rozet bilgi balonları kartın dışına taşabilsin
    // (Card varsayılan olarak overflow-hidden).
    <Card className="overflow-visible">
      <CardContent className="space-y-4">
        {vehicle}
        {result && <ResultCardBody result={result} />}
        {result && actions}
      </CardContent>
    </Card>
  );
}
