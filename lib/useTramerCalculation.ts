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
  /** Sunucunun ilk render'daki araç ve tramerler için hesapladığı sonuç. Yalnızca ilk
   *  render'da okunur; girdiler değişene kadar istek atılmaz. */
  initialResult?: CalcResult | null;
};

// Sonuç hangi araca aitse onun anahtarıyla saklanır; böylece araç değişince ya da
// seçim kalkınca dışarı verilen değer türetme yoluyla null olur (effect içinde
// setState'e gerek kalmaz).
type CalcState = { key: string | null; result: CalcResult | null; error: string | null };

type Inputs = Pick<UseTramerCalculationParams, "brandCode" | "modelCode" | "year" | "tramers">;

function toRequest({ brandCode, modelCode, year, tramers }: Inputs): CalcRequest | null {
  if (brandCode === null || modelCode === null || year === null) return null;
  return { brand_code: brandCode, model_code: modelCode, year, tramers };
}

export function useTramerCalculation({
  ready,
  brandCode,
  modelCode,
  year,
  tramers,
  onResult,
  initialResult,
}: UseTramerCalculationParams) {
  const isReady = ready && brandCode !== null && modelCode !== null && year !== null;
  const vehicleKey = isReady ? `${brandCode}|${modelCode}|${year}` : null;
  // tramers dizisinin kimliği her render'da değişebilir; içeriğe göre stabil bir
  // anahtar kullanarak gereksiz/sonsuz yeniden hesaplamayı önle.
  const inputKey = vehicleKey === null ? null : `${vehicleKey}|${JSON.stringify(tramers)}`;

  const [state, setState] = useState<CalcState>(() => ({
    key: vehicleKey,
    result: (vehicleKey !== null && initialResult) || null,
    error: null,
  }));
  const [loading, setLoading] = useState(false);
  const reqId = useRef(0);
  // initialResult'ın ait olduğu girdi; girdiler bir kez değişince geçerliliği biter.
  const initial = useRef(
    inputKey !== null && initialResult ? { inputKey, result: initialResult, reported: false } : null,
  );

  // Debounce zamanlayıcısı run()'ı çalıştırdığında güncel girdileri kullansın diye
  // son değerleri ref'te tut. Ref yalnızca effect içinde yazılır — render sırasında değil.
  const latest = useRef({ brandCode, modelCode, year, tramers, onResult, vehicleKey });
  useEffect(() => {
    latest.current = { brandCode, modelCode, year, tramers, onResult, vehicleKey };
  });

  const run = useCallback(async () => {
    const { onResult, vehicleKey } = latest.current;
    const req = toRequest(latest.current);
    if (req === null) return;
    const id = ++reqId.current;
    setLoading(true);
    try {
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

  useEffect(() => {
    if (vehicleKey === null) {
      ++reqId.current; // çalışan isteği geçersiz kıl: stale yanıt onResult'ı tetiklemesin / loading'i açık bırakmasın
      return;
    }
    if (initial.current?.inputKey === inputKey) {
      const req = toRequest(latest.current);
      if (req !== null && !initial.current.reported) {
        initial.current.reported = true; // StrictMode effect'i iki kez çalıştırır
        latest.current.onResult?.(req, initial.current.result);
      }
      return;
    }
    initial.current = null;
    const t = setTimeout(run, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [vehicleKey, inputKey, run]);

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
