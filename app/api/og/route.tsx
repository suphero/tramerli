import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { getVehicle, searchVehicles, getAgeRows } from "@/lib/catalog";
import { runCalculate } from "@/lib/catalog-service";
import type { AgeModelRowOut, AgeBrandRowOut } from "@/lib/catalog-service";
import { getDb } from "@/lib/d1";
import { latestPricePeriod } from "@/lib/db";
import type { AgeSort } from "@/lib/db";
import { parseTramerParams, clampTramersToVehicleYear } from "@/lib/share";
import { buildShareCard } from "@/lib/og/card";
import { buildPresetCard, type PresetCardRow } from "@/lib/og/preset-card";
import { ogFonts } from "@/lib/og/fonts";
import { getPreset } from "@/lib/presets";
import type { FinderPreset } from "@/lib/presets";
import { formatMonthYear, formatPeriod, isPriceStale } from "@/lib/format";

export const dynamic = "force-dynamic";

// Veri aylık (TSB), saatlik gecikmeler görünmez. Kenar cache'i bu yolu saklamaz
// (worker/cache-policy.ts); bu yüzden CATALOG_TTL_SECONDS'tan uzun olabilir.
const OG_TTL_SECONDS = 21600;

type CacheLike = { match(req: Request): Promise<Response | undefined>; put(req: Request, res: Response): Promise<void> };
function getCache(): CacheLike | null {
  const c = (globalThis as unknown as { caches?: { default?: CacheLike } }).caches;
  return c?.default ?? null;
}

// Best-effort Workers Cache (lib/cache.ts ilkesi): yok/hata → canlı üretim.
async function cacheMatch(u: URL): Promise<Response | null> {
  const cache = getCache();
  if (!cache) return null;
  try { return (await cache.match(new Request(u.toString()))) ?? null; } catch { return null; }
}

async function cachePut(u: URL, res: Response): Promise<void> {
  const cache = getCache();
  if (!cache) return;
  try { await cache.put(new Request(u.toString()), res.clone()); } catch { /* best-effort */ }
}

// yas preset dalı: age servisinin ilk 10 satırından (n=1, oran) kaynak-damgalı
// liste kartı. Boş liste veya dönem yoksa (D1 kesintisi dahil) 404 — asla
// yarım/yanlış kart üretilmez.
async function yasPresetCard(
  preset: FinderPreset
): Promise<{ rows: PresetCardRow[]; stampLabel: string } | null> {
  const level = preset.level ?? "model";
  let rows;
  try {
    rows = await getAgeRows(level, preset.sort as AgeSort, 1, "oran", 10, 0);
  } catch {
    return null;
  }
  if (rows.length === 0) return null;

  const period = await latestPricePeriod(getDb());
  if (period === null) return null;

  const cardRows: PresetCardRow[] =
    level === "model"
      ? (rows as AgeModelRowOut[]).map((r, i) => ({
          rank: i + 1,
          label: `${r.to_year} ${r.brand.name} ${r.model.name}`,
          price: 0,
          realChange: r.drop_ratio,
        }))
      : (rows as AgeBrandRowOut[]).map((r, i) => ({
          rank: i + 1,
          label: `${r.brand.name} (${r.model_count} model)`,
          price: 0,
          realChange: r.drop_ratio,
        }));

  return {
    rows: cardRows,
    stampLabel: `Kaynak: TSB Kasko Değer Listesi · ${formatPeriod(period)} · 1 yıl farkı`,
  };
}

// Preset dalı: /bul listelerinin ilk 10 satırından kaynak-damgalı liste kartı.
// Bilinmeyen slug ve boş liste 404 — asla yarım kart üretilmez.
async function presetImage(u: URL, slug: string): Promise<Response> {
  const preset = getPreset(slug);
  if (!preset) return NextResponse.json({ error: "unknown preset" }, { status: 404 });

  // Cache anahtarı yalnız slug'dan kurulur — preset dalı başka param okumaz,
  // junk paramlar cache'i parçalayıp bedava render yaptırmasın (en çok 4 giriş).
  const canonicalUrl = new URL(`/api/og?preset=${slug}`, u.origin);

  const hit = await cacheMatch(canonicalUrl);
  if (hit) return hit;

  let cardRows: PresetCardRow[];
  let stampLabel: string;

  if (preset.axis === "yas") {
    const card = await yasPresetCard(preset);
    if (!card) return NextResponse.json({ error: "no rows" }, { status: 404 });
    cardRows = card.rows;
    stampLabel = card.stampLabel;
  } else {
    const basis = preset.basis ?? "enflasyon";
    let rows;
    try {
      rows = await searchVehicles({ sort: preset.sort, basis, limit: 10, offset: 0 });
    } catch {
      // Spec: D1 kesintisi de 404 — yarım kart yerine görselsiz karta düş.
      return NextResponse.json({ error: "no rows" }, { status: 404 });
    }
    if (rows.length === 0) return NextResponse.json({ error: "no rows" }, { status: 404 });

    stampLabel =
      preset.axis === "reel"
        ? `Kaynak: TSB kasko + ${basis === "usd" ? "TCMB USD/TRY" : "TÜİK TÜFE"} · ${formatPeriod(rows[0].start_period)} → ${formatPeriod(rows[0].end_period)}`
        : `Kaynak: TSB Kasko Değer Listesi · ${formatPeriod(rows[0].end_period)}`;

    cardRows = rows.map((r, i) => ({
      rank: i + 1,
      label: `${r.year} ${r.brand.name} ${r.model.name}`,
      price: r.current_price,
      realChange: r.real_change,
    }));
  }

  const res = new ImageResponse(
    buildPresetCard({ title: preset.h1, axis: preset.axis, basis: preset.basis ?? "enflasyon", rows: cardRows, stampLabel }),
    {
      width: 1200, height: 630, fonts: ogFonts(),
      headers: { "Cache-Control": `public, max-age=${OG_TTL_SECONDS}` },
    }
  );
  await cachePut(canonicalUrl, res);
  return res;
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  const presetSlug = u.searchParams.get("preset");
  if (presetSlug !== null) return presetImage(u, presetSlug);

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

  const hit = await cacheMatch(u);
  if (hit) return hit;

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
  await cachePut(u, res);
  return res;
}
