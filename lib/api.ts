export type Brand = { code: number; name: string };
export type Model = { code: number; name: string };
export type Tramer = { date: string; amount: number };
export type CalcRequest = {
  brand_code: number;
  model_code: number;
  year: number;
  tramers: Tramer[];
};
export type MonthPrice = { period: string; price: number; valid_from: string; valid_to: string };
export type MonthValue = { period: string; tramersiz: number; tramerli: number };
export type CalcResult = {
  current_price: number;
  total_ratio: number;
  current_tramer: number;
  value_with_tramer: number;
  price_valid_from: string;
  price_valid_to: string;
  warnings: string[] | null;
  monthly?: MonthValue[];
};

function baseUrl(): string {
  // Same-origin Next.js route handlers now back the browser client.
  return "/api";
}

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(baseUrl() + path);
  if (!res.ok) throw new Error(`İstek başarısız (${res.status})`);
  return (await res.json()) as T;
}

export function getYears(): Promise<number[]> {
  return getJSON<number[]>("/years");
}

export function getBrands(year: number): Promise<Brand[]> {
  return getJSON<Brand[]>(`/years/${year}/brands`);
}

export function getModels(year: number, brandCode: number): Promise<Model[]> {
  return getJSON<Model[]>(`/years/${year}/brands/${brandCode}/models`);
}

export async function calculate(req: CalcRequest): Promise<CalcResult> {
  const res = await fetch(baseUrl() + "/calculate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(`Hesaplama başarısız (${res.status})`);
  return (await res.json()) as CalcResult;
}

export function getPriceHistory(
  year: number,
  brandSlug: string,
  modelSlug: string,
): Promise<MonthPrice[]> {
  return getJSON<MonthPrice[]>(`/catalog/${year}/${brandSlug}/${modelSlug}/prices`);
}

export type CatalogSlugItem = { code: number; name: string; slug: string };
export type FinderRow = {
  year: number; brand: CatalogSlugItem; model: CatalogSlugItem; current_price: number;
  nominal_change: number; real_change: number; start_price: number; end_period: number; start_period: number;
};

export function searchVehicles(params: Record<string, string | number>): Promise<FinderRow[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
  return getJSON<FinderRow[]>(`/search?${qs.toString()}`);
}

export type AgeModelRow = {
  to_year: number; from_year: number;
  brand: CatalogSlugItem; model: CatalogSlugItem;
  price: number; drop_amount: number; drop_ratio: number;
};
export type AgeBrandRow = {
  brand: CatalogSlugItem; model_count: number; max_to_year: number;
  drop_amount: number; drop_ratio: number;
};

export function searchAge(params: Record<string, string | number>): Promise<AgeModelRow[] | AgeBrandRow[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
  return getJSON(`/search?${qs.toString()}`);
}

export function getFx(): Promise<Record<string, number>> {
  return getJSON<Record<string, number>>("/fx");
}
