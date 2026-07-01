import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getPriceHistoryBySlug } from "@/lib/catalog-service";
export const dynamic = "force-dynamic";
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ year: string; brand: string; model: string }> }
) {
  const { year, brand, model } = await params;
  const y = Number(year);
  if (!Number.isInteger(y)) return NextResponse.json({ error: "invalid year" }, { status: 400 });
  const hist = await getPriceHistoryBySlug(getDb(), y, brand, model);
  if (hist === null) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(hist);
}
