import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { listModels } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ year: string; brand: string }> }) {
  const { year, brand } = await params;
  const y = Number(year), b = Number(brand);
  if (!Number.isInteger(y) || !Number.isInteger(b))
    return NextResponse.json({ error: "invalid path" }, { status: 400 });
  return NextResponse.json(await listModels(getDb(), y, b));
}
