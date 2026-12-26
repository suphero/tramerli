// Blood WASM'ını çalıştırır: isteği verir, istediği sorguları D1'de yürütür, yanıtı kurar.
// İş kuralı içermez. Bellek biçimi blood/wire.blood ile aynı olmalı.

type Row = Record<string, unknown>;

export type BloodInput = {
  method: string;
  path: string;
  query: [string, string][];
  body: string;
  now_ms: number;
  assets: { css: string[]; js: string[]; ga_id: string };
  /** Blood'ın son sorgu yanıtındaki `state`, olduğu gibi; ilk turda boş. */
  state: string;
  /** Yalnızca son turda istenen sorguların satırları, istenen sırada. */
  results: Row[][];
};

/** Tur bilgisi olmadan, isteğin kendisi. */
export type BloodRequest = Omit<BloodInput, "state" | "results">;

type Header =
  | { kind: "pass" }
  | { kind: "query"; state: string; statements: { sql: string; params: (string | number)[] }[] }
  | { kind: "response"; status: number; headers: [string, string][] };

type Reply = Exclude<Header, { kind: "response" }> | { kind: "response"; response: Response };

type Exports = {
  memory: WebAssembly.Memory;
  __wasm_call_ctors(): void;
  blood_alloc(size: number, align: number): number;
  blood_free(ptr: number, size: number): void;
  handle(input: number, inputLength: number, out: number, outLength: number): number;
};

const MAX_QUERY_ROUNDS = 6;
const MAX_BODY_BYTES = 65536;
const INITIAL_OUTPUT_BYTES = 256 * 1024;
const ALIGN = 16;

/**
 * İsteği `run`'ın girdisine çevirir. Sınırı aşan ya da yarıda kopan gövde boş metin olur: gövde
 * bekleyen route onu bozuk gövde gibi reddeder, ötekiler etkilenmez.
 */
export async function bloodInput(
  req: Request, assets: BloodInput["assets"], now_ms: number,
): Promise<BloodRequest> {
  const url = new URL(req.url);
  const body = await readBody(req).catch(() => "");
  return { method: req.method, path: url.pathname, query: [...url.searchParams], body, now_ms, assets };
}

/** Gövde MAX_BODY_BYTES'tan büyükse boş metin; fazlası okunmaz. */
async function readBody(req: Request): Promise<string> {
  if (Number.parseInt(req.headers.get("content-length") ?? "", 10) > MAX_BODY_BYTES) return "";
  if (!req.body) return "";

  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0; // Başlık eksik ya da yanlış olabilir; gerçekten okunan baytlar da sayılır.
  while (true) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      // Beklenmez: klonlanmış gövdede iptal, öteki kopya da bitene kadar tamamlanmaz.
      reader.cancel().catch(() => {});
      return "";
    }
    text += decoder.decode(value, { stream: true });
  }
}

const instantiateModule = (module: WebAssembly.Module) => new WebAssembly.Instance(module, {});

export function createBlood(module: WebAssembly.Module, instantiate = instantiateModule) {
  // Tüm istekler aynı örneği paylaşır: `handle` senkrondur ve istek durumu tutmaz.
  let wasm: ReturnType<typeof start> | null = null;

  return {
    /** null: istek Blood'ın işi değil ya da Blood hata verdi. */
    async run(input: BloodRequest, db: D1Database): Promise<Response | null> {
      let state = "";
      let results: Row[][] = [];

      for (let round = 0; ; round++) {
        let reply: Reply;
        try {
          wasm ??= start(instantiate(module));
          reply = decodeReply(wasm.handle(JSON.stringify({ ...input, state, results } satisfies BloodInput)));
        } catch (error) {
          wasm = null; // Trap eden örneğin belleği bozuk olabilir; bir daha kullanılmaz.
          console.error("blood_trap", input.path, error instanceof Error ? error.message : String(error));
          return null;
        }

        if (reply.kind === "pass") return null;
        if (reply.kind === "response") return reply.response;
        if (round === MAX_QUERY_ROUNDS) {
          console.error("blood_loop", input.path);
          return null;
        }

        try {
          if (!db) throw new Error("DB binding'i yok");
          const statements = reply.statements.map(({ sql, params }) => db.prepare(sql).bind(...params));
          results = (await db.batch<Row>(statements)).map((result) => result.results);
          state = reply.state;
        } catch (error) {
          // Neden yalnızca burada bilinir: track-db.ts hatanın olduğunu işaretler, ne olduğunu değil.
          const values = [...reply.statements.flatMap(({ params }) => params), ...input.query.map(([, value]) => value), input.body];
          console.error("blood_d1", input.path, reason(error, values));
          return unavailable();
        }
      }
    },
  };
}

function start(instance: WebAssembly.Instance) {
  const wasm = instance.exports as Exports;
  wasm.__wasm_call_ctors();

  const alloc = (size: number) => {
    const ptr = wasm.blood_alloc(size, ALIGN) >>> 0;
    if (ptr === 0) throw new Error("blood_alloc: bellek yetmedi");
    return { ptr, size };
  };
  // Bellek her çağrıda büyüyebilir; görünüm saklanmaz.
  const memory = () => new Uint8Array(wasm.memory.buffer);

  let out = alloc(INITIAL_OUTPUT_BYTES);

  return {
    /** Çıktının bir kopyasını döner. Fırlatırsa örnek atılmalıdır; bellek geri verilmez. */
    handle(json: string): Uint8Array<ArrayBuffer> {
      const bytes = new TextEncoder().encode(json);
      const input = alloc(bytes.length);
      memory().set(bytes, input.ptr);
      const call = () => wasm.handle(input.ptr, input.size, out.ptr, out.size) >>> 0;

      let length = call();
      if (length > out.size) {
        wasm.blood_free(out.ptr, out.size);
        out = alloc(length);
        length = call();
      }
      if (length === 0 || length > out.size) throw new Error(`handle: geçersiz uzunluk ${length}`);

      const output = memory().slice(out.ptr, out.ptr + length);
      wasm.blood_free(input.ptr, input.size);
      return output;
    },
  };
}

function decodeReply(bytes: Uint8Array<ArrayBuffer>): Reply {
  try {
    return parseReply(bytes);
  } catch {
    // Asıl ileti yanıttan alıntı içerebilir; günlüğe istek verisi yazılmaz.
    throw new Error("handle: geçersiz yanıt");
  }
}

function parseReply(bytes: Uint8Array<ArrayBuffer>): Reply {
  const bodyAt = 4 + new DataView(bytes.buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, bodyAt))) as Header;
  if (header.kind !== "response") return header;

  const body = bytes.subarray(bodyAt);
  // 304 gibi durum kodları boş da olsa gövde kabul etmez.
  return { kind: "response", response: new Response(body.length ? body : null, header) };
}

/** Hatanın günlüğe yazılacak nedeni. Hiç fırlatmaz: gizlenemeyen ileti yazılmaz. */
function reason(error: unknown, values: (string | number)[]): string {
  try {
    return redact(error instanceof Error ? error.message : String(error), values);
  } catch {
    return "neden gizlendi";
  }
}

/**
 * D1 iletileri bağlanan değeri içerebilir (D1_TYPE_ERROR); istek verisi günlüğe yazılmaz.
 * On binlerce karakterlik bir değerden kurulan düzenli ifade derlenemez ve fırlatır.
 */
function redact(message: string, values: (string | number)[]): string {
  const patterns = values
    .map(String)
    .filter((value) => value !== "" && message.includes(value)) // Büyük gövde düzenli ifadeye girmesin.
    .sort((a, b) => b.length - a.length) // Bir değer başka birinin parçasıysa uzun olan önce eşleşir.
    .map((value) => {
      // "1" değeri "price1" adını bozmasın: sözcük karakterleri yalnızca bütün sözcük olarak eşleşir.
      const before = /^[\p{L}\p{N}_]/u.test(value) ? "(?<![\\p{L}\\p{N}_])" : "";
      const after = /[\p{L}\p{N}_]$/u.test(value) ? "(?![\\p{L}\\p{N}_])" : "";
      return before + value.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&") + after;
    });
  return patterns.length ? message.replace(new RegExp(patterns.join("|"), "gu"), "[değer]") : message;
}

function unavailable(): Response {
  return new Response("Veriler şu anda alınamıyor. Lütfen daha sonra tekrar deneyin.", {
    status: 503,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      // next.config.ts'teki güvenlik başlıkları; Blood kendi yanıtlarına wire.blood'da ekler.
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    },
  });
}
