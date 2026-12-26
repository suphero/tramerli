// Worker girişi. Mantık handler.ts'tedir; burası yalnızca build çıktısını bağlar.
// OpenNext'in dışa aktardığı Durable Object sınıfları wrangler.jsonc'de
// bağlanmadığı için yeniden dışa aktarılmaz.
import openNext from "../.open-next/worker.js";
import wasm from "../blood/dist/tramerli.wasm";
import { bloodInput, createBlood } from "./blood";
import { purgeWhenDue } from "./cache-purge";
import assets from "./generated/assets.json";
import { createHandler } from "./handler";

// WASM örneği burada değil, Blood'a giden ilk istekte kurulur.
const blood = createBlood(wasm);

const worker = {
  fetch: createHandler({
    next: openNext.fetch,
    blood: async (req, env) => blood.run(await bloodInput(req, assets, Date.now()), env.DB),
  }),
  // Aynı dışa aktarımda kalmalı: ctx.cache.purge yalnızca çağıran giriş noktasının cache'ini temizler.
  scheduled: (controller: ScheduledController, env: Env, ctx: ExecutionContext) =>
    purgeWhenDue(controller.scheduledTime, env.DB, ctx.cache),
};

export default worker;
