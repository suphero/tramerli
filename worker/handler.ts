import { edgeSeconds, withCachePolicy, type Source } from "./cache-policy";

/** null: bu isteği almıyorum. */
export type Fetcher = (req: Request, env: Env, ctx: ExecutionContext) => Promise<Response | null>;

/** İsteği önce Blood'a, o almazsa Next'e verir; çıkan yanıta cache politikasını yazar. */
export function createHandler({ next, blood }: { next: Fetcher; blood: Fetcher | null }): Fetcher {
  return async (req, env, ctx) => {
    // Klon: Blood gövdeyi okuyup null dönerse Next aynı gövdeyi yine okuyabilmeli.
    const fromBlood = blood ? await blood(req.clone() as Request, env, ctx) : null;
    if (fromBlood) return applyPolicy(req, fromBlood, "blood");

    const fromNext = await next(req, env, ctx);
    return fromNext && applyPolicy(req, fromNext, "next");
  };
}

function applyPolicy(req: Request, res: Response, source: Source): Response {
  const seconds = isShareable(req, res) ? edgeSeconds(req.method, new URL(req.url), res.status, source) : 0;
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
