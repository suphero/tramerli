export type Brand = { code: number; name: string };
export type Model = { code: number; name: string };
export type Tramer = { date: string; amount: number };
export type CalcRequest = {
  brand_code: number;
  model_code: number;
  year: number;
  tramers: Tramer[];
};
export type CalcResult = {
  current_price: number;
  total_ratio: number;
  current_tramer: number;
  tramerli_value: number;
  warnings: string[] | null;
};

function baseUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL;
  if (!url) throw new Error("NEXT_PUBLIC_API_URL is not set");
  return url.replace(/\/$/, "");
}

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(baseUrl() + path);
  if (!res.ok) throw new Error(`İstek başarısız (${res.status})`);
  return (await res.json()) as T;
}

export function getBrands(): Promise<Brand[]> {
  return getJSON<Brand[]>("/brands");
}

export function getModels(brandCode: number): Promise<Model[]> {
  return getJSON<Model[]>(`/brands/${brandCode}/models`);
}

export function getYears(brandCode: number, modelCode: number): Promise<number[]> {
  return getJSON<number[]>(`/brands/${brandCode}/models/${modelCode}/years`);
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
