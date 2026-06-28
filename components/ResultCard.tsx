import type { CalcResult } from "@/lib/api";
import {
  formatCurrency,
  formatPercent,
  formatPriceValidity,
  formatMonthYear,
  isPriceStale,
} from "@/lib/format";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { InfoBadge } from "@/components/InfoBadge";

/**
 * Değer/sonuç gövdesi — kendi Card sarmalayıcısı YOK. Birleşik "değerleme"
 * kartının (araç + değer) içinde, araç başlığının altında render edilir.
 *
 * Kaynak/uyarı ve güncellik bilgisi rozetlerin arkasına alınır: RESMÎ TSB
 * rozeti kaynak + sorumluluk metnini, yeşil "Güncel" / kırmızı "Güncel değil"
 * rozeti ise geçerlilik/eskilik bilgisini tıklanınca gösterir.
 */
export function ResultCardBody({ result }: { result: CalcResult }) {
  const stale = isPriceStale(result.price_valid_to, new Date());
  const hasTramer = result.total_ratio > 0;

  // Fiyat eskiyse "güncel" demek yanıltıcı; "son bilinen" ifadesine geç.
  const headingLabel = hasTramer
    ? "Aracınızın tramerli değeri"
    : stale
      ? "Son bilinen değer"
      : "Güncel değer";
  const subtitleLabel = hasTramer
    ? stale
      ? "Tramer düşülmüş son bilinen piyasa değeri"
      : "Tramer düşülmüş güncel piyasa değeri"
    : stale
      ? "Son bilinen piyasa değeri · TSB kasko"
      : "Güncel piyasa değeri · TSB kasko";

  return (
    <div className="space-y-4">
      <div>
        {/* Başlık + rozetler aynı satırda; değer ve alt başlık altta tam genişlikte
            akar (rozet sütunu artık alt başlığın genişliğini kısıtlamaz). */}
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {headingLabel}
          </p>

          <div className="flex shrink-0 items-center gap-1.5">
            <InfoBadge label="RESMÎ TSB" className="bg-gold text-gold-foreground">
              <span className="font-semibold text-foreground">Kaynak: TSB Kasko Değer Listesi.</span>{" "}
              Bu bir tahmindir; referans değerdir, kesin değer için ekspertiz yaptırın.
            </InfoBadge>

            <InfoBadge
              label={stale ? "GÜNCEL DEĞİL" : "GÜNCEL"}
              className={stale ? "bg-destructive text-white" : "bg-emerald-600 text-white"}
            >
              {stale
                ? `Bu fiyat en güncel aya ait olmayabilir; sistemdeki en son veri ${formatMonthYear(result.price_valid_from)} dönemine ait.`
                : formatPriceValidity(result.price_valid_from, result.price_valid_to)}
            </InfoBadge>
          </div>
        </div>

        <p className="text-4xl font-bold tracking-tight text-foreground tabular-nums">
          {formatCurrency(result.value_with_tramer)}
        </p>
        <p className="text-xs text-muted-foreground">{subtitleLabel}</p>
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
    </div>
  );
}
