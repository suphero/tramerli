import { sendGAEvent } from "@next/third-parties/google";
import type { CalcRequest, CalcResult } from "@/lib/api";

// Okunabilir etiketler (kodların yanına GA raporlarında ad da görünsün diye).
// Opsiyonel — çağıran tarafta yoksa GA event'inden tamamen düşerler.
export type CalcLabels = { brand?: string | null; model?: string | null };

// GA4'e "hesapla" custom event'i gönderir. Her iki hesaplama giriş noktasından
// da (serbest /hesapla sayfası ve SSG araç sayfaları) başarılı bir sonuçtan
// sonra çağrılır — böylece sadece tamamlanan değerlemeleri sayarız.
//
// NEXT_PUBLIC_GA_ID tanımlı değilse (dev/preview) sessizce no-op olur; GA henüz
// init olmadığı için sendGAEvent yalnızca konsola uyarı basar, onu da bu guard
// ile susturuyoruz.
export function trackCalculate(
  req: CalcRequest,
  result: CalcResult,
  labels?: CalcLabels,
): void {
  if (!process.env.NEXT_PUBLIC_GA_ID) return;

  // Tamamlanan bir değerlemeyi GA4'e custom event olarak gönderiyoruz.
  // Sadece anonim, toplu analiz için anlamlı alanlar — PII yok.
  sendGAEvent("event", "hesapla", {
    vehicle_year: req.year,
    brand_code: req.brand_code,
    model_code: req.model_code,
    ...(labels?.brand ? { brand_name: labels.brand } : {}),
    ...(labels?.model ? { model_name: labels.model } : {}),
    tramer_count: req.tramers.length,
    has_tramer: req.tramers.length > 0,
    value_with_tramer: result.value_with_tramer,
  });
}

// Paylaşım eylemleri (link kopyalama / PNG indirme / native paylaşım) — PII'siz.
export function trackShare(
  kind: "link" | "image" | "native",
  v: { year: number; brand?: string | null; model?: string | null; tramerCount: number },
): void {
  if (!process.env.NEXT_PUBLIC_GA_ID) return;
  sendGAEvent("event", `share_${kind}`, {
    vehicle_year: v.year,
    ...(v.brand ? { brand_name: v.brand } : {}),
    ...(v.model ? { model_name: v.model } : {}),
    tramer_count: v.tramerCount,
  });
}

// Finder liste paylaşımı — aynı share_* event adları, içerik list_slug ile ayrışır. PII yok.
export function trackShareList(
  kind: "link" | "image" | "native",
  slug: string,
): void {
  if (!process.env.NEXT_PUBLIC_GA_ID) return;
  sendGAEvent("event", `share_${kind}`, { list_slug: slug });
}
