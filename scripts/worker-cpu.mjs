// `tramerli` worker'ının günlük CPU kullanımını Cloudflare GraphQL Analytics'ten okur.
//
//   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
//     node scripts/worker-cpu.mjs 2026-12-20 2026-12-25
//
// Tarihler UTC gün, iki uç da dahil. Ortalama için yalnız tam (bitmiş) günleri ver.
//
// Blood geçişi öncesi başlangıç değerleri (2026-12-20..25, altı tam gün):
// 437.552 istek, günde 4.386 CPU-saniye, istek başına 60,1 ms,
// günlük P50 26,9 ile 36,7 ms arası.

import { pathToFileURL } from "node:url";

const ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";

const QUERY = `query ($accountTag: string!, $from: Date!, $to: Date!) {
  viewer {
    accounts(filter: { accountTag: $accountTag }) {
      workersInvocationsAdaptive(
        limit: 1000
        filter: { scriptName: "tramerli", date_geq: $from, date_leq: $to }
        orderBy: [date_ASC]
      ) {
        dimensions { date }
        sum { requests cpuTimeUs }
        quantiles { cpuTimeP50 cpuTimeP99 }
      }
    }
  }
}`;

/**
 * Günlerin ortalaması; istek başına süre toplam CPU / toplam istektir.
 * @param {{ date: string, requests: number, cpuTimeUs: number }[]} days
 */
export function summarize(days) {
  const requests = days.reduce((total, day) => total + day.requests, 0);
  const cpuTimeUs = days.reduce((total, day) => total + day.cpuTimeUs, 0);
  return {
    days: days.length,
    requestsPerDay: days.length ? requests / days.length : 0,
    cpuSecondsPerDay: days.length ? cpuTimeUs / 1_000_000 / days.length : 0,
    cpuMsPerRequest: requests ? cpuTimeUs / 1_000 / requests : 0,
  };
}

/**
 * @param {{ from: string, to: string, token: string, accountId: string }} params
 * @param {(url: string, init: RequestInit) => Promise<Response>} [fetchImpl]
 */
export async function fetchDays({ from, to, token, accountId }, fetchImpl = fetch) {
  let response;
  try {
    response = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { accountTag: accountId, from, to } }),
    });
  } catch {
    // Asıl hata mesajı Authorization başlığını (token'ı) içerebilir; yazdırma.
    throw new Error("Cloudflare API'ye bağlanılamadı.");
  }
  if (!response.ok) throw new Error(`Cloudflare API isteği başarısız: HTTP ${response.status}`);

  const { data, errors } = await response.json();
  if (errors?.length) throw new Error(`GraphQL hatası: ${errors.map((e) => e.message).join("; ")}`);
  const account = data.viewer.accounts[0];
  if (!account) throw new Error("Hesap bulunamadı: CLOUDFLARE_ACCOUNT_ID değerini kontrol et.");

  return account.workersInvocationsAdaptive.map(({ dimensions, sum, quantiles }) => ({
    date: dimensions.date,
    ...sum,
    ...quantiles,
  }));
}

const number = (value, digits = 0) =>
  value.toLocaleString("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

async function main([from, to]) {
  const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? "");
  if (!isDate(from) || !isDate(to)) {
    throw new Error("Kullanım: node scripts/worker-cpu.mjs <başlangıç YYYY-AA-GG> <bitiş YYYY-AA-GG>");
  }
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: accountId } = process.env;
  if (!token || !accountId) {
    throw new Error("CLOUDFLARE_API_TOKEN ve CLOUDFLARE_ACCOUNT_ID ortam değişkenleri gerekli.");
  }

  const days = await fetchDays({ from, to, token, accountId });
  if (days.length === 0) throw new Error("Bu tarih aralığında veri yok.");

  for (const day of days) {
    console.log(
      `${day.date}: ${number(day.requests)} istek, ${number(day.cpuTimeUs / 1_000_000)} CPU-sn, ` +
        `P50 ${number(day.cpuTimeP50 / 1_000, 1)} ms, P99 ${number(day.cpuTimeP99 / 1_000, 1)} ms`,
    );
  }
  const summary = summarize(days);
  console.log(
    `Ortalama (${summary.days} gün): günde ${number(summary.requestsPerDay)} istek, ` +
      `günde ${number(summary.cpuSecondsPerDay)} CPU-sn, istek başına ${number(summary.cpuMsPerRequest, 1)} ms`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`Hata: ${error.message}`);
    process.exitCode = 1;
  });
}
