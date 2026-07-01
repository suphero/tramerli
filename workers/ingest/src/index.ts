import { runIngest } from "./run";

export interface Env {
  DB: D1Database;
  EVDS_API_KEY: string;
}

export default {
  async scheduled(event: ScheduledController, env: Env): Promise<void> {
    const result = await runIngest(env.DB, {
      now: new Date(event.scheduledTime),
      base: "https://tsb.org.tr",
      evdsKey: env.EVDS_API_KEY,
      months: 3,
      fetchText: async (url) => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`GET ${url} → ${r.status}`);
        return r.text();
      },
      fetchBytes: async (url) => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`GET ${url} → ${r.status}`);
        return r.arrayBuffer();
      },
    });
    console.log(`ingest: ${result.monthsWritten} month(s), ${result.cpiWritten} CPI row(s)`);
  },
};
