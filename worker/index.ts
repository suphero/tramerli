// Worker girişi. Mantık handler.ts'tedir; burası yalnızca build çıktısını bağlar.
// OpenNext'in dışa aktardığı Durable Object sınıfları wrangler.jsonc'de
// bağlanmadığı için yeniden dışa aktarılmaz.
import openNext from "../.open-next/worker.js";
import { createHandler } from "./handler";

const worker = {
  fetch: createHandler({ next: openNext.fetch, blood: null }),
};

export default worker;
