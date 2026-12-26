// Saatlik cron: Blood sayfalarının okuduğu veri ya da takvime bağlı bir metin değiştiyse sayfa
// cache'ini boşaltır. Durum saklamaz: bir olay 3 saat boyunca temizleme nedenidir. Böylece kaçan bir
// çalışma telafi edilir ve temizlemeden önce başlayıp sonra saklanan bir sayfa da bir sonrakinde silinir.

const HOUR_MS = 3_600_000;
const WINDOW_MS = 3 * HOUR_MS;
const RETRY_MS = 72 * HOUR_MS;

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
    // 06:00'dan önce biter; içe aktarmadan sonraki 3 gün o saatte bir kez daha temizlenir.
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
  // zaman damgası yok): son kursuz kopyayı import_retry siler, 3 günden geç gelen kurda ise sonraki olay.
  if (pricePeriod !== null && (fxPeriod ?? 0) < pricePeriod) reasons.push("fx_behind");
  return reasons;
}

/**
 * Hata günlüğe yazılır ve fırlatılır; Cloudflare çalışmayı başarısız gösterir. Ayrı bir yeniden deneme yoktur:
 * sonraki çalışma, ancak o anda da bir neden varsa temizler.
 */
export async function purgeWhenDue(now: number, db: D1Database, cache: CacheContext | undefined): Promise<void> {
  // Her çalışmada bakılır: bozuk kurulum ilk saatte görünsün, ilk içe aktarmada değil. `wrangler dev`de cache yoktur.
  if (!cache) {
    console.error("cache_purge_failed", "ctx.cache yok");
    throw new Error("ctx.cache yok");
  }

  const reasons = purgeReasons(now, await readState(db)).join(",");
  if (!reasons) return;

  try {
    const { success, errors } = await cache.purge({ purgeEverything: true });
    if (!success) throw new Error(errors.map(({ code, message }) => `${code} ${message}`).join("; "));
  } catch (error) {
    console.error("cache_purge_failed", reasons, messageOf(error));
    throw error;
  }
  console.log("cache_purged", reasons);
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
