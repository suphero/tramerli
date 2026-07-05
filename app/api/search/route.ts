import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { searchSlugged, searchAgeModelsSlugged, searchAgeBrandsSlugged } from "@/lib/catalog-service";
import type { SearchFilters, AgeSort, AgeMetric } from "@/lib/db";
import { cached } from "@/lib/cache";
import { CATALOG_TTL_SECONDS } from "@/lib/catalog";

export const dynamic = "force-dynamic";

const AGE_SORTS = new Set<AgeSort>(["age_drop_min", "age_drop_max"]);
const VALID_SORTS = new Set(["price_asc", "price_desc", "retention_asc", "retention_desc", ...AGE_SORTS]);
const VALID_METRICS = new Set<AgeMetric>(["oran", "tutar"]);
const VALID_LEVELS = new Set(["model", "marka"]);

export async function GET(req: Request) {
  const u = new URL(req.url);
  const sort = u.searchParams.get("sort") || "price_desc";
  if (!VALID_SORTS.has(sort)) return NextResponse.json({ error: "invalid sort" }, { status: 400 });
  // Absent params are null; present ones must parse to a finite number
  // (NaN would throw D1_TYPE_ERROR at bind time → 500 instead of 400).
  const num = (k: string) => { const v = u.searchParams.get(k); return v ? Number(v) : null; };
  const yearMin = num("year_min"), yearMax = num("year_max");
  const priceMin = num("price_min"), priceMax = num("price_max");
  const limitRaw = num("limit"), offsetRaw = num("offset");
  const invalid = [yearMin, yearMax, priceMin, priceMax, limitRaw, offsetRaw].some(
    (n) => n !== null && !Number.isFinite(n)
  ) || (limitRaw !== null && !Number.isInteger(limitRaw)) || (offsetRaw !== null && !Number.isInteger(offsetRaw));
  if (invalid) return NextResponse.json({ error: "invalid filter" }, { status: 400 });
  const limit = Math.min(limitRaw && limitRaw > 0 ? limitRaw : 25, 100);
  const offset = offsetRaw && offsetRaw > 0 ? offsetRaw : 0;

  const basisRaw = u.searchParams.get("basis");
  if (basisRaw !== null && basisRaw !== "enflasyon" && basisRaw !== "usd") {
    return NextResponse.json({ error: "invalid basis" }, { status: 400 });
  }
  const basis = basisRaw === "usd" ? "usd" : "enflasyon";

  if (AGE_SORTS.has(sort as AgeSort)) {
    const nRaw = u.searchParams.get("n");
    const n = nRaw === null ? 1 : Number(nRaw);
    if (!Number.isInteger(n) || n < 1 || n > 5) return NextResponse.json({ error: "invalid n" }, { status: 400 });

    const m = u.searchParams.get("m") ?? "oran";
    if (!VALID_METRICS.has(m as AgeMetric)) return NextResponse.json({ error: "invalid metric" }, { status: 400 });

    const l = u.searchParams.get("l") ?? "model";
    if (!VALID_LEVELS.has(l)) return NextResponse.json({ error: "invalid level" }, { status: 400 });

    // 500 cap — never reaches the service (or the cache) past this offset+limit.
    if (offset + limit > 500) return NextResponse.json([]);

    const f = { n, sort: sort as AgeSort, metric: m as AgeMetric, limit, offset };
    const key = `age-${sort}-${l}-${m}-${n}-${limit}-${offset}`;
    const rows = l === "model"
      ? await cached(key, CATALOG_TTL_SECONDS, () => searchAgeModelsSlugged(getDb(), f))
      : await cached(key, CATALOG_TTL_SECONDS, () => searchAgeBrandsSlugged(getDb(), f));
    return NextResponse.json(rows);
  }

  const f: SearchFilters = { sort, yearMin, yearMax, priceMin, priceMax, limit, offset, basis };
  return NextResponse.json(await searchSlugged(getDb(), f));
}
