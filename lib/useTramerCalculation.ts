import { useCallback, useEffect, useRef, useState } from "react";
import { calculate, type Tramer, type CalcResult, type CalcRequest } from "@/lib/api";

const DEBOUNCE_MS = 350;

type UseTramerCalculationParams = {
  ready: boolean;
  brandCode: number | null;
  modelCode: number | null;
  year: number | null;
  tramers: Tramer[];
  onResult?: (req: CalcRequest, res: CalcResult) => void;
};

export function useTramerCalculation({
  ready,
  brandCode,
  modelCode,
  year,
  tramers,
  onResult,
}: UseTramerCalculationParams) {
  const [result, setResult] = useState<CalcResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reqId = useRef(0);
  // En güncel girdileri ref'te tut: recalc() çağrıldığında stale closure yakalamasın.
  const latest = useRef({ ready, brandCode, modelCode, year, tramers, onResult });
  latest.current = { ready, brandCode, modelCode, year, tramers, onResult };

  const run = useCallback(async () => {
    const { ready, brandCode, modelCode, year, tramers, onResult } = latest.current;
    if (!ready || brandCode === null || modelCode === null || year === null) return;
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const req: CalcRequest = { brand_code: brandCode, model_code: modelCode, year, tramers };
      const res = await calculate(req);
      if (id !== reqId.current) return; // daha yeni bir istek başladı
      setResult(res);
      onResult?.(req, res);
    } catch (e) {
      if (id === reqId.current) setError(e instanceof Error ? e.message : "Bir hata oluştu");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  // tramers dizisinin kimliği her render'da değişebilir; içeriğe göre stabil bir
  // anahtar kullanarak gereksiz/sonsuz yeniden hesaplamayı önle.
  const tramersKey = JSON.stringify(tramers);

  useEffect(() => {
    if (!ready || brandCode === null || modelCode === null || year === null) {
      ++reqId.current; // çalışmakta olan isteği geçersiz kıl: geç gelen cevap result'ı kirletmesin
      setResult(null);
      setError(null);
      return;
    }
    const t = setTimeout(run, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [ready, brandCode, modelCode, year, tramersKey, run]);

  return { result, loading, error, recalc: run };
}
