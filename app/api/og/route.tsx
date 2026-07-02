import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { getVehicle } from "@/lib/catalog";
import { runCalculate } from "@/lib/catalog-service";
import { getDb } from "@/lib/d1";
import { parseTramerParams, clampTramersToVehicleYear } from "@/lib/share";
import { buildShareCard } from "@/lib/og/card";
import { ogFonts } from "@/lib/og/fonts";
import { formatMonthYear, isPriceStale } from "@/lib/format";

export const dynamic = "force-dynamic";

// Veri aylık (TSB) — lib/catalog.ts CATALOG_TTL_SECONDS ile aynı gerekçe.
const OG_TTL_SECONDS = 21600;

type CacheLike = { match(req: Request): Promise<Response | undefined>; put(req: Request, res: Response): Promise<void> };
function getCache(): CacheLike | null {
  const c = (globalThis as unknown as { caches?: { default?: CacheLike } }).caches;
  return c?.default ?? null;
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  const yearParam = u.searchParams.get("year");
  // Number(null) === 0 and Number("") === 0 — an absent/empty `year` must not
  // masquerade as year 0 and burn a D1 lookup.
  const year = yearParam === null || yearParam === "" ? NaN : Number(yearParam);
  const brand = u.searchParams.get("brand");
  const model = u.searchParams.get("model");
  if (!Number.isInteger(year) || year < 1900 || year > 2100 || !brand || !model) {
    return NextResponse.json({ error: "invalid params" }, { status: 400 });
  }
  const tramers = parseTramerParams(u.searchParams.getAll("t"));

  // Best-effort Workers Cache (lib/cache.ts ilkesi): yok/hata → canlı üretim.
  const cache = getCache();
  const cacheKey = new Request(u.toString());
  if (cache) {
    try { const hit = await cache.match(cacheKey); if (hit) return hit; } catch { /* canlıya düş */ }
  }

  const v = await getVehicle(year, brand, model);
  if (!v) return NextResponse.json({ error: "unknown vehicle" }, { status: 404 });
  // TramerRows.toTramers ile hizalı: sayfa hidrasyonunun görmediği kayıt
  // og görselinde de görünmesin (bkz. lib/share.ts clampTramersToVehicleYear).
  const clamped = clampTramersToVehicleYear(tramers, year);
  const calc = await runCalculate(getDb(), {
    brand_code: v.brand.code, model_code: v.model.code, year, tramers: clamped,
  });
  if (!calc) return NextResponse.json({ error: "no price" }, { status: 404 });

  const res = new ImageResponse(
    buildShareCard({
      year, brandName: v.brand.name, modelName: v.model.name,
      valueWithTramer: calc.value_with_tramer, currentPrice: calc.current_price,
      currentTramer: calc.current_tramer, totalRatio: calc.total_ratio,
      hasTramer: calc.total_ratio > 0,
      stale: isPriceStale(calc.price_valid_to, new Date()),
      periodLabel: formatMonthYear(calc.price_valid_from),
    }),
    {
      width: 1200, height: 630, fonts: ogFonts(),
      headers: { "Cache-Control": `public, max-age=${OG_TTL_SECONDS}` },
    }
  );
  if (cache) {
    try { await cache.put(cacheKey, res.clone()); } catch { /* best-effort */ }
  }
  return res;
}
