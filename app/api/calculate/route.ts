import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { runCalculate } from "@/lib/catalog-service";
export const dynamic = "force-dynamic";

// Strict YYYY-MM-DD with a real calendar date; the value feeds SQL string
// comparisons (lib/db.ts priceAt), where a malformed date silently matches
// nothing and falls back to the earliest price.
function isValidISODate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}
export async function POST(req: Request) {
  // Check content-length cap (64KB)
  const contentLength = req.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > 65536) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  let body: { brand_code: number; model_code: number; year: number; tramers?: { date: string; amount: number }[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  // Validate field types
  if (
    !Number.isInteger(body.brand_code) ||
    !Number.isInteger(body.model_code) ||
    !Number.isInteger(body.year)
  ) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  const tramers = body.tramers ?? [];
  if (
    !Array.isArray(tramers) ||
    !tramers.every(
      t =>
        t && typeof t === "object" && typeof t.date === "string" && isValidISODate(t.date) &&
        Number.isFinite(t.amount) && t.amount >= 0
    )
  ) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  if (tramers.length > 50) return NextResponse.json({ error: "too many tramer records" }, { status: 400 });
  const out = await runCalculate(getDb(), {
    brand_code: body.brand_code, model_code: body.model_code, year: body.year, tramers,
  });
  if (out === null) return NextResponse.json({ error: "no current price for this vehicle" }, { status: 404 });
  return NextResponse.json(out);
}
