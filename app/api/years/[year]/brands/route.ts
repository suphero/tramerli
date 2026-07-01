import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { listBrands } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  const y = Number(year);
  if (!Number.isInteger(y)) return NextResponse.json({ error: "invalid year" }, { status: 400 });
  return NextResponse.json(await listBrands(getDb(), y)); // [{code,name}] — codes for the calculator
}
