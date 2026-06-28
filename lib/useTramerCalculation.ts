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

// Sonuç hangi araca aitse onun anahtarıyla saklanır; böylece araç değişince ya da
// seçim kalkınca dışarı verilen değer türetme yoluyla null olur (effect içinde
// setState'e gerek kalmaz).
type CalcState = { key: string | null; result: CalcResult | null; error: string | null };

export function useTramerCalculation({
  ready,
  brandCode,
  modelCode,
  year,
  tramers,
  onResult,
}: UseTramerCalculationParams) {
  const [state, setState] = useState<CalcState>({ key: null, result: null, error: null });
  const [loading, setLoading] = useState(false);
  const reqId = useRef(0);

  const isReady = ready && brandCode !== null && modelCode !== null && year !== null;
  const vehicleKey = isReady ? `${brandCode}|${modelCode}|${year}` : null;

  // Debounce zamanlayıcısı run()'ı çalıştırdığında güncel girdileri kullansın diye
  // son değerleri ref'te tut. Ref yalnızca effect içinde yazılır — render sırasında değil.
  const latest = useRef({ brandCode, modelCode, year, tramers, onResult, vehicleKey });
  useEffect(() => {
    latest.current = { brandCode, modelCode, year, tramers, onResult, vehicleKey };
  });

  const run = useCallback(async () => {
    const { brandCode, modelCode, year, tramers, onResult, vehicleKey } = latest.current;
    if (brandCode === null || modelCode === null || year === null) return;
    const id = ++reqId.current;
    setLoading(true);
    try {
      const req: CalcRequest = { brand_code: brandCode, model_code: modelCode, year, tramers };
      const res = await calculate(req);
      if (id !== reqId.current) return; // daha yeni bir istek başladı
      setState({ key: vehicleKey, result: res, error: null });
      onResult?.(req, res);
    } catch (e) {
      if (id !== reqId.current) return;
      setState({ key: vehicleKey, result: null, error: e instanceof Error ? e.message : "Bir hata oluştu" });
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  // tramers dizisinin kimliği her render'da değişebilir; içeriğe göre stabil bir
  // anahtar kullanarak gereksiz/sonsuz yeniden hesaplamayı önle.
  const tramersKey = JSON.stringify(tramers);

  useEffect(() => {
    if (vehicleKey === null) {
      ++reqId.current; // çalışan isteği geçersiz kıl: stale yanıt onResult'ı tetiklemesin / loading'i açık bırakmasın
      return;
    }
    const t = setTimeout(run, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [vehicleKey, tramersKey, run]);

  // Sonuç/hata yalnızca güncel araca aitse görünür; loading araç hazır değilken
  // false'a türetilir (not-ready'de geçersiz kılınan istek setLoading(false)'ı
  // atladığından raw loading takılı kalabilir).
  const current = state.key === vehicleKey;
  return {
    result: current ? state.result : null,
    error: current ? state.error : null,
    loading: vehicleKey === null ? false : loading,
  };
}
