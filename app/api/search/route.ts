import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { searchSlugged } from "@/lib/catalog-service";
import type { SearchFilters } from "@/lib/db";

export const dynamic = "force-dynamic";

const VALID_SORTS = new Set(["price_asc", "price_desc", "retention_asc", "retention_desc"]);

export async function GET(req: Request) {
  const u = new URL(req.url);
  const sort = u.searchParams.get("sort") || "price_desc";
  if (!VALID_SORTS.has(sort)) return NextResponse.json({ error: "invalid sort" }, { status: 400 });
  const num = (k: string) => { const v = u.searchParams.get(k); return v ? Number(v) : null; };
  const limitRaw = num("limit"); const offsetRaw = num("offset");
  const f: SearchFilters = {
    sort,
    yearMin: num("year_min"), yearMax: num("year_max"),
    priceMin: num("price_min"), priceMax: num("price_max"),
    limit: Math.min(limitRaw && limitRaw > 0 ? limitRaw : 25, 100),
    offset: offsetRaw && offsetRaw > 0 ? offsetRaw : 0,
  };
  return NextResponse.json(await searchSlugged(getDb(), f));
}
