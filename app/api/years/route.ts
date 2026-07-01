import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getYearsList } from "@/lib/catalog-service";
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(await getYearsList(getDb()));
}
