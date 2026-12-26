// Saatlik cron: Blood sayfalarının okuduğu veri ya da takvime bağlı bir metin değiştiyse sayfa
// cache'ini boşaltır. Durum saklamaz: bir olay 3 saat boyunca temizleme nedenidir. Böylece kaçan bir
// çalışma telafi edilir ve temizlemeden önce başlayıp sonra saklanan bir sayfa da bir sonrakinde silinir.
//
// Temizleme `scheduled` içinde YAPILAMAZ: orada ctx.cache.purge `success: true` döner ama hiçbir sayfayı
// silmez (önizlemede ölçüldü, 2026-12-26). Bu yüzden cron, Worker'ın kendi `fetch`ine istek gönderir.

const HOUR_MS = 3_600_000;
const WINDOW_MS = 3 * HOUR_MS;
const RETRY_MS = 72 * HOUR_MS;

// Ziyaretçi bu adla Worker'a ulaşamaz: Cloudflare yalnızca hesaptaki bir alan adına gelen isteği yönlendirir
// ve `.internal` genel DNS'te yoktur. Karar başlığa ya da yola değil, yalnızca bu ada göre verilir.
const PURGE_HOST = "cache-purge.internal";

/** `importedAt`: SQLite `datetime('now')` metni, UTC. Dönemler YYYYMM. */
export type DataState = { importedAt: string | null; pricePeriod: number | null; fxPeriod: number | null };

export type PurgeReason = "import" | "import_retry" | "fx_month_closed" | "badge" | "new_year" | "fx_behind";

// Ingest bir ayın fiyatlarını, markalarını ve modellerini parça parça, source_files satırını en son
// yazar; yarım veriyle saklanan sayfa bu yüzden o satırdan sonraki temizlemede silinir.
const STATE_SQL = `SELECT (SELECT MAX(imported_at) FROM source_files) AS importedAt,
  (SELECT MAX(year * 100 + month) FROM source_files) AS pricePeriod,
  (SELECT MAX(period) FROM fx_index) AS fxPeriod`;

/** Cache'in `now` anında temizlenmesi için nedenler; boşsa temizlenmez. */
export function purgeReasons(now: number, { importedAt, pricePeriod, fxPeriod }: DataState): PurgeReason[] {
  const recent = (event: number) => event <= now && now < event + WINDOW_MS;
  const today = new Date(now);
  const [year, month] = [today.getUTCFullYear(), today.getUTCMonth()];

  const reasons: PurgeReason[] = [];
  if (importedAt !== null) {
    const imported = parseUtc(importedAt);
    if (recent(imported)) reasons.push("import");
    // Penceredeki çalışmaların hepsi kaçmış ya da kur fiyatlardan sonra gelmiş olabilir. Günlük kur işi
    // 06:00'dan önce biter; içe aktarma 72 saatten yeniyse o saatte bir kez daha temizlenir (olağan 05:24
    // içe aktarmasında: sonraki iki gün).
    else if (imported <= now && now < imported + RETRY_MS && today.getUTCHours() === 6) reasons.push("import_retry");
  }
  // Biten ayın ortalama kuru kesinleşti; ingest kuru her gün 06:00'dan önce yazar.
  if (recent(Date.UTC(year, month, 2, 6))) reasons.push("fx_month_closed");
  // isPriceStale (lib/format.ts): fiyat aralığı hep ayın 1'inde kapanır, rozet 10 gün sonra değişir.
  // Son aya bağlı değil: yeni ayda fiyatı olmayan aracın rozeti ondan bir ay önce değişir.
  if (recent(Date.UTC(year, month, 11))) reasons.push("badge");
  // currentYear (lib/format.ts): yıl UTC+3'e göre değişir.
  if (recent(Date.UTC(year, 11, 31, 21))) reasons.push("new_year");
  // Arıza: fiyatı gelen ayın kuru yok; sayfalar en fazla bir saat yaşasın. Kurun geldiği an bilinmez (fx_index'te
  // zaman damgası yok): son kursuz kopyayı import_retry siler; son import_retry'dan sonra gelen kurda ise sonraki olay.
  if (pricePeriod !== null && (fxPeriod ?? 0) < pricePeriod) reasons.push("fx_behind");
  return reasons;
}

/**
 * Gerekiyorsa temizler ve nedenleri döner; gerekmiyorsa "". `cache`, `fetch`e verilen ctx'ten gelmelidir.
 * Hata günlüğe yazılır ve fırlatılır. Ayrı bir yeniden deneme yoktur: sonraki çalışma, ancak o anda da bir
 * neden varsa temizler.
 */
export async function purgeWhenDue(now: number, db: D1Database, cache: CacheContext | undefined): Promise<string> {
  // Her çalışmada bakılır: bozuk kurulum ilk saatte görünsün, ilk içe aktarmada değil. `wrangler dev`de cache yoktur.
  if (!cache) {
    console.error("cache_purge_failed", "ctx.cache yok");
    throw new Error("ctx.cache yok");
  }

  const reasons = purgeReasons(now, await readState(db)).join(",");
  if (!reasons) return "";

  try {
    const { success, errors } = await cache.purge({ purgeEverything: true });
    if (!success) throw new Error(errors.map(({ code, message }) => `${code} ${message}`).join("; "));
  } catch (error) {
    console.error("cache_purge_failed", reasons, messageOf(error));
    throw error;
  }
  console.log("cache_purged", reasons);
  return reasons;
}

async function readState(db: D1Database): Promise<DataState> {
  try {
    const state = await db.prepare(STATE_SQL).first<DataState>();
    if (!state) throw new Error("satır dönmedi");
    return state;
  } catch (error) {
    console.error("cache_purge_d1", messageOf(error));
    throw error;
  }
}

/** Başka bir biçim fırlatır: yanlış okunan bir an, temizlemenin sessizce hiç yapılmaması demektir. */
function parseUtc(text: string): number {
  const ms = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(text) ? Date.parse(`${text.replace(" ", "T")}Z`) : NaN;
  if (Number.isNaN(ms)) throw new Error(`source_files.imported_at okunamadı: ${text}`);
  return ms;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** `scheduled` buradan başlar. Beklenen yanıt gelmezse fırlatır; Cloudflare çalışmayı başarısız gösterir. */
export async function requestPurge(
  scheduledTime: number, self: { fetch(url: string, init: RequestInit): Promise<Response> } | undefined,
): Promise<void> {
  try {
    if (!self) throw new Error("WORKER_SELF_REFERENCE binding'i yok");
    const res = await self.fetch(`https://${PURGE_HOST}/`, { method: "POST", body: JSON.stringify({ scheduledTime }) });
    const text = await res.text();
    if (res.status !== 200) throw new Error(`${res.status} ${text.slice(0, 200)}`);
    if (typeof parseObject(text)?.purged !== "string") throw new Error("beklenmeyen yanıt");
  } catch (error) {
    console.error("cache_purge_failed", "scheduled", messageOf(error));
    throw error;
  }
}

export const isPurgeRequest = (req: Request) => new URL(req.url).hostname === PURGE_HOST;

/** `requestPurge`'ün isteğini yanıtlar: `{ purged: nedenler }` ya da hata. */
export async function answerPurge(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (req.method !== "POST") return answer(405, { error: "yalnızca POST" });
  const scheduledTime = parseObject(await req.text())?.scheduledTime;
  if (typeof scheduledTime !== "number") return answer(400, { error: "scheduledTime sayı olmalı" });

  try {
    return answer(200, { purged: await purgeWhenDue(scheduledTime, env.DB, ctx.cache) });
  } catch (error) {
    return answer(500, { error: messageOf(error) });
  }
}

/** Başlıksız ya da yalnızca Cache-Control'lü bir yanıta güvenilmez: ikisi de açıkça saklamayı kapatır. */
const answer = (status: number, body: Record<string, string>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "Cloudflare-CDN-Cache-Control": "no-store" } });

function parseObject(text: string): Record<string, unknown> | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
