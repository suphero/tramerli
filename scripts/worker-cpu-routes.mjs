// Bir worker'ın canlı kaydını süre boyunca izler, route türü başına CPU süresini yazar.
//
//   node scripts/worker-cpu-routes.mjs <worker adı> <saniye>
//
// `wrangler tail` kaydı IP, başlık ve tam adres içerir. Her kayıt okunur okunmaz bellekte
// { route türü, durum, CPU ms } üçlüsüne indirgenir; ham kayıt ne yazılır ne saklanır.
// Kayıtta yanıtı Blood'ın mı Next'in mi verdiği görünmez: BLOOD_ROUTES değişmeden önce ve
// sonra ayrı ayrı ölç. Bütün worker'ın günlük toplamı için: scripts/worker-cpu.mjs.

import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";

/** @typedef {{ route: string, status: number, cpuMs: number | null }} Sample */

const PAGES = ["/hesapla", "/hesapla/[year]", "/hesapla/[year]/[brand]", "/hesapla/[year]/[brand]/[model]"];
const APIS = ["calculate", "catalog", "fx", "og", "revalidate", "search", "years"];
const METHODS = ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const OTHER = "diğer";

/** Yalnızca burada yazılı adları döner: adresin kendisi çıktıya giremez. */
function pageRoute(pathname) {
  const segments = pathname.split("/").filter(Boolean);
  const [first, second] = segments;
  if (!first) return "/";
  if (/^(sitemap[^/]*\.xml|robots\.txt)$/.test(first) || (first === "hesapla" && second === "sitemap")) return "sitemap/robots";
  if (first === "hesapla") return PAGES[segments.length - 1] ?? OTHER;
  if (first === "api") return `/api/${APIS.includes(second) ? second : OTHER}`;
  if (first === "_next" || first === "_b") return `/${first}/*`;
  if (["bul", "rehber", "istatistikler"].includes(first)) return second ? `/${first}/*` : `/${first}`;
  return OTHER;
}

/**
 * Tek bir tail kaydını indirger; HTTP isteği değilse null.
 * @returns {Sample | null}
 */
export function reduceEvent(event) {
  const request = event?.event?.request;
  if (typeof request?.url !== "string" || !URL.canParse(request.url)) return null;
  const { pathname, searchParams } = new URL(request.url);
  const { method } = request;
  const prefix = method === "GET" || method === "HEAD" ? "" : `${METHODS.includes(method) ? method : "diğer metot"} `;
  return {
    route: prefix + pageRoute(pathname) + (searchParams.has("_rsc") ? " (RSC)" : ""),
    status: Number(event.event.response?.status ?? 0),
    cpuMs: typeof event.cpuTime === "number" ? event.cpuTime : null,
  };
}

/**
 * Art arda yazılmış JSON nesnelerini metin parçalarından ayırır; çözülemeyen nesne null gelir.
 * @param {(value: unknown) => void} onObject
 * @returns {(chunk: string) => void}
 */
export function splitObjects(onObject) {
  let text = "";
  let depth = 0;
  let inString = false;
  let escaped = false;
  return (chunk) => {
    for (const char of chunk) {
      if (depth === 0 && char !== "{") continue;
      text += char;
      if (escaped) escaped = false;
      else if (inString) {
        if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
      } else if (char === '"') inString = true;
      else if (char === "{") depth++;
      else if (char === "}" && --depth === 0) {
        onObject(parse(text));
        text = "";
      }
    }
  };
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null; // Hata mesajı ham kayıttan parça taşır; yazdırma.
  }
}

const number = (value, min = 0) =>
  value.toLocaleString("tr-TR", { minimumFractionDigits: min, maximumFractionDigits: 1 });
const sum = (values) => values.reduce((total, value) => total + value, 0);
const cpuTimes = (samples) => samples.map(({ cpuMs }) => cpuMs).filter((ms) => ms !== null).sort((a, b) => a - b);
const percentile = (sorted, p) => (sorted.length ? number(sorted[Math.ceil(sorted.length * p) - 1]) : "-");

/**
 * @param {Sample[]} samples
 * @param {number} skipped istek olmayan ya da çözülemeyen kayıt sayısı
 */
export function report(samples, skipped) {
  const total = sum(cpuTimes(samples));
  const missing = samples.filter(({ cpuMs }) => cpuMs === null).length;
  const rows = [...Map.groupBy(samples, ({ route }) => route)]
    .map(([route, group]) => ({ route, group, sorted: cpuTimes(group) }))
    .sort((a, b) => sum(b.sorted) - sum(a.sorted))
    .map(({ route, group, sorted }) => {
      const statuses = [...Map.groupBy(group, ({ status }) => status)].sort(([a], [b]) => a - b);
      return [
        route, group.length, percentile(sorted, 0.5), percentile(sorted, 0.95), number(sum(sorted) / 1000, 1),
        `%${number(total ? (100 * sum(sorted)) / total : 0)}`,
        statuses.map(([status, { length }]) => `${status}: ${length}`).join(", "),
      ].join(" | ");
    });
  return [
    `istek: ${samples.length}, toplam CPU: ${number(total / 1000, 1)} sn, CPU süresi olmayan: ${missing}, istek olmayan kayıt: ${skipped}`,
    "tür | istek | P50 ms | P95 ms | toplam sn | pay | durumlar",
    ...rows,
  ].join("\n");
}

/** Süre dolana, Ctrl+C'ye basılana ya da tail kapanana kadar izler. */
function watch(worker, seconds) {
  /** @type {Sample[]} */
  const samples = [];
  let skipped = 0;
  // stderr yutulur; kendi süreç grubunda çalışır ki npx'in başlattığı wrangler da kapansın.
  const tail = spawn("npx", ["wrangler", "tail", worker, "--format", "json"], {
    stdio: ["ignore", "pipe", "ignore"],
    detached: true,
  });
  tail.stdout.setEncoding("utf8");
  tail.stdout.on("data", splitObjects((value) => {
    const sample = reduceEvent(value);
    if (sample) samples.push(sample);
    else skipped++;
  }));

  return new Promise((resolve, reject) => {
    let stopping = false;
    let timer;
    // Süreç grubu kendiliğinden kapanmış olabilir (ESRCH, macOS'ta EPERM). Toplanan sayılar yine yazılmalı.
    const kill = (signal) => {
      try {
        process.kill(-tail.pid, signal);
      } catch (error) {
        console.error(`Uyarı: wrangler tail'e ${signal} gönderilemedi (${error.code}); açık kalmadığını kontrol et.`);
      }
    };
    const stop = () => {
      stopping = true;
      clearTimeout(timer);
      kill("SIGINT");
      timer = setTimeout(() => {
        kill("SIGKILL");
        // Çıktıyı başka bir süreç açık tutuyorsa "close" gelmez.
        tail.stdout.destroy();
        resolve({ samples, skipped });
      }, 5000);
    };
    timer = setTimeout(stop, seconds * 1000);
    process.once("SIGINT", stop);
    tail.once("error", reject);
    tail.once("close", (code) => {
      clearTimeout(timer);
      process.removeListener("SIGINT", stop);
      if (stopping || samples.length) resolve({ samples, skipped });
      else reject(new Error(`wrangler tail kapandı (kod ${code}). Oturumu ve worker adını kontrol et.`));
    });
  });
}

async function main([worker, seconds]) {
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(worker ?? "") || !/^[1-9]\d*$/.test(seconds ?? "")) {
    throw new Error("Kullanım: node scripts/worker-cpu-routes.mjs <worker adı> <saniye>");
  }
  const { samples, skipped } = await watch(worker, Number(seconds));
  console.log(report(samples, skipped));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`Hata: ${error.message}`);
    process.exitCode = 1;
  });
}
