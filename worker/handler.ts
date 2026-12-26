import { isBloodRoute } from "./blood-routes";
import { answerPurge, isPurgeRequest } from "./cache-purge";
import { edgeSeconds, withCachePolicy, type Source } from "./cache-policy";
import { trackDb } from "./track-db";

/** null: bu isteği almıyorum. */
export type Fetcher = (req: Request, env: Env, ctx: ExecutionContext) => Promise<Response | null>;

/**
 * BLOOD_ROUTES'ta açık olan route'u önce Blood'a, o almazsa Next'e verir; çıkan yanıta cache politikasını yazar.
 * Cron'un temizleme isteğini kendisi yanıtlar.
 */
export function createHandler({ next, blood }: { next: Fetcher; blood: Fetcher | null }): Fetcher {
  return async (req, originalEnv, ctx) => {
    if (isPurgeRequest(req)) return answerPurge(req, originalEnv, ctx);

    const { env, failed } = trackDb(originalEnv);

    const fromBlood = blood && isBloodRoute(req, env.BLOOD_ROUTES) ? await askBlood(blood, req, env, ctx) : null;
    if (fromBlood) return applyPolicy(req, fromBlood, "blood", failed());

    const fromNext = await next(req, env, ctx);
    return fromNext && applyPolicy(req, fromNext, "next", failed());
  };
}

/** Hiç reddetmez: Blood tarafındaki her hata null olur ve isteği Next yanıtlar. */
async function askBlood(blood: Fetcher, req: Request, env: Env, ctx: ExecutionContext): Promise<Response | null> {
  try {
    // Klon: Blood gövdeyi okuyup null dönerse Next aynı gövdeyi yine okuyabilmeli.
    return await blood(req.clone() as Request, env, ctx);
  } catch (error) {
    // Yalnızca hatanın adı: ileti istek verisi içerebilir.
    console.error("blood_failed", new URL(req.url).pathname, error instanceof Error ? error.name : typeof error);
    return null;
  }
}

// Karar başlıklar hazır olunca verilir; gövde akarken oluşan D1 hatası görülmez. Bu,
// app/ altında loading.tsx ya da Suspense olmadığı için yeterli: Next yanıtı ancak
// sayfanın veri okumaları bitince döner. generateMetadata ayrı akabilir, ama yalnızca
// sayfanın da beklediği okumaları yapar. Bunlar değişirse bu karar da değişmeli.
function applyPolicy(req: Request, res: Response, source: Source, d1Failed: boolean): Response {
  const url = new URL(req.url);
  if (d1Failed) console.warn("d1_failed", url.pathname);

  const seconds = !d1Failed && isShareable(req, res) ? edgeSeconds(req.method, url, res.status, source) : 0;
  const out = withCachePolicy(res, seconds);
  if (seconds > 0 && source === "next") varyOnRsc(out.headers);
  return out;
}

/** Tek bir ziyaretçiye ya da Next'in istemci geçişine ait yanıtlar paylaşılamaz. */
function isShareable(req: Request, res: Response): boolean {
  return !req.headers.has("RSC") && !req.headers.has("Authorization") && !res.headers.has("Set-Cookie");
}

/** Next aynı yolda RSC başlığına göre HTML ya da RSC verisi döner; saklanan kopya bunu bildirmeli. */
function varyOnRsc(headers: Headers): void {
  const names = (headers.get("Vary") ?? "").split(",").map((name) => name.trim().toLowerCase());
  if (!names.includes("rsc")) headers.append("Vary", "RSC");
}
