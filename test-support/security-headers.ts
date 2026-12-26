import { vi } from "vitest";

// next.config.ts yüklenirken yerel workerd'yi başlatır.
vi.mock("@opennextjs/cloudflare", () => ({ initOpenNextCloudflareForDev: () => {} }));

/** Next'in her yola eklediği başlıklar (next.config.ts), küçük harfli adlarıyla. */
export async function securityHeaders(): Promise<Record<string, string>> {
  const { default: nextConfig } = await import("@/next.config");
  const rules = await nextConfig.headers!();
  if (rules.length !== 1 || rules[0].source !== "/(.*)") throw new Error("next.config.ts artık yola göre başlık yazıyor");
  return Object.fromEntries(rules[0].headers.map(({ key, value }) => [key.toLowerCase(), value]));
}
