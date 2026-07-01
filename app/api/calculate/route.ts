import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { runCalculate } from "@/lib/catalog-service";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  let body: { brand_code: number; model_code: number; year: number; tramers?: { date: string; amount: number }[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  const tramers = body.tramers ?? [];
  if (tramers.length > 50) return NextResponse.json({ error: "too many tramer records" }, { status: 400 });
  const out = await runCalculate(getDb(), {
    brand_code: body.brand_code, model_code: body.model_code, year: body.year, tramers,
  });
  if (out === null) return NextResponse.json({ error: "no current price for this vehicle" }, { status: 404 });
  return NextResponse.json(out);
}
