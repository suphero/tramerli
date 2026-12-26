# Blood Worker, Faz 1: Cache ve Araç Sayfası Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tüm sayfaların önüne Workers Cache koymak, sonra araç sayfasını ve `/api/calculate`'i Blood WASM'dan sunmak.

**Architecture:** Yeni JS girişi (`worker/index.ts`) OpenNext worker'ını sarar ve her yanıta açık bir cache politikası yazar. Blood route'ları durumsuz bir `handle` fonksiyonuna gider: fonksiyon ya sorgu listesi ya yanıt döner, girişteki döngü sorguları D1'de çalıştırıp yeniden çağırır. Blood'ın almadığı ya da trap ettiği istek OpenNext'e düşer.

**Tech Stack:** Blood 0.0.23 (`wasm32-unknown-unknown`, `cdylib`), Cloudflare Workers + D1 + Workers Cache, OpenNext 1.20.1, Next 16.2.9, React 19, Vite 8, Tailwind 4, Vitest 4.

**Spec:** `docs/superpowers/specs/2026-12-26-blood-worker-design.md` (geçiş sırası 1, 2 ve 3)

## Global Constraints

- Blood sürümü tam olarak `0.0.23`. Kod yazmadan önce `blood` skill'i okunur.
- Next kodu yazmadan önce `node_modules/next/dist/docs/` içindeki ilgili kılavuz okunur (`AGENTS.md`).
- Worker adı `tramerli`; `DB`, `ASSETS`, `IMAGES`, `WORKER_SELF_REFERENCE` binding'leri değişmez.
- Veri gecikmesi toplam en fazla 6 saat: Blood sayfaları 21600 sn; Next sayfaları 10800 sn + sorgu cache'i 10800 sn.
- `stale-while-revalidate` kullanılmaz; `stale-if-error=0` yazılır.
- SQL değerleri her zaman bağlı parametredir. HTML yazıcısı varsayılan olarak kaçış uygular.
- Yanıt içeriği isteğin host'una bağlı olamaz; mutlak URL'ler `https://tramerli.com` sabitinden üretilir.
- Kullanıcıya görünen metin Türkçedir ve mevcut sayfadakiyle birebir aynıdır.
- Çalışma `blood-worker` branch'inde yapılır. `main`'e push üretime deploy eder: **push/merge yalnızca kullanıcı onayıyla.**

## Review Focus

1. `?utm_source=…` veya `fbclid` ile gelen istek: sayfa normal açılır, cache'e yazılmaz. (Task 2)
2. Geçersiz, eksik veya 10'dan fazla `t` parametresi: sayfa bozulmaz, geçerli ilk 10 kayıt kullanılır. (Task 5, 9)
3. Adında `<`, `&`, `"` geçen marka/model: metinde, attribute'ta ve gömülü JSON'da kaçırılır. (Task 6, 9)
4. D1 hatası: yanıt 503 ve `no-store`; boş veya fiyatsız sayfa cache'lenmez. (Task 4)
5. JavaScript kapalı ya da ada yüklenemedi: araç adı ve fiyat yine görünür. (Task 9)

## Dosya yapısı

| Dosya | Sorumluluk |
|---|---|
| `worker/cache-policy.ts` | Hangi yanıt kaç saniye cache'lenir; başlıkları yazar |
| `worker/blood.ts` | WASM örneği, bellek, sorgu döngüsü, trap yönetimi |
| `worker/index.ts` | Route seçimi: Blood ya da OpenNext |
| `blood/main.blood` | `handle` export'u, route dağıtımı |
| `blood/wire.blood` | Girdi/çıktı biçimi |
| `blood/tr.blood`, `slug.blood`, `tramer.blood`, `calc.blood` | `lib/` içindeki aynı işin karşılıkları |
| `blood/html.blood`, `shell.blood` | HTML yazıcısı; sayfa iskeleti, üst ve alt alan |
| `blood/query.blood` | SQL metinleri |
| `blood/leaf.blood`, `calculate.blood` | Araç sayfası; hesaplama API'si |
| `islands/main.tsx`, `islands/islands.css` | React adalarını bağlar; Blood sayfalarının CSS'i |
| `vite.islands.config.ts` | Ada derlemesi |

---

### Task 1: CPU ölçüm betiği

**Files:**
- Create: `scripts/worker-cpu.mjs`
- Test: `scripts/worker-cpu.test.ts`

**Interfaces:**
- Produces: `summarize(days: { date: string; requests: number; cpuTimeUs: number }[]): { days: number; requestsPerDay: number; cpuSecondsPerDay: number; cpuMsPerRequest: number }`

Karşılaştırılacak başlangıç (2026-12-20 ile 12-25, altı tam gün): 437.552 istek, günde 4.386 CPU-saniye, istek başına 60,1 ms, günlük P50 26,9 ile 36,7 ms arası.

- [ ] **Step 1: Başarısız testi yaz** (`// @vitest-environment node`)

```ts
it("tam günlerin ortalamasını verir", () => {
  expect(summarize([
    { date: "2026-12-20", requests: 100, cpuTimeUs: 6_000_000 },
    { date: "2026-12-21", requests: 300, cpuTimeUs: 6_000_000 },
  ])).toEqual({ days: 2, requestsPerDay: 200, cpuSecondsPerDay: 6, cpuMsPerRequest: 30 });
});
it("boş listede sıfır döner", () => {
  expect(summarize([])).toEqual({ days: 0, requestsPerDay: 0, cpuSecondsPerDay: 0, cpuMsPerRequest: 0 });
});
```

- [ ] **Step 2:** `npm ci && npx vitest run scripts/worker-cpu.test.ts`. Beklenen: FAIL (modül yok).
- [ ] **Step 3:** `summarize`'ı ve CLI'ı yaz: `node scripts/worker-cpu.mjs 2026-12-20 2026-12-25`. CLI, `CLOUDFLARE_API_TOKEN` ve `CLOUDFLARE_ACCOUNT_ID` ile GraphQL `workersInvocationsAdaptive` (`scriptName: "tramerli"`, `sum { requests cpuTimeUs }`, `quantiles { cpuTimeP50 cpuTimeP99 }`, `dimensions { date }`) sorgular, günleri ve özeti yazar.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5: Kullanıcıdan route kırılımı al.** Workers Observability izni ya da panel çıktısı. Son 24 saatte route başına istek, CPU P50 ve toplamı spec'in "Problem" bölümüne ekle. Araç sayfası ile `/api/calculate` toplam CPU'nun küçük bir kısmıysa **dur ve kullanıcıya sıralamayı sor.** Veri gelmezse Task 2 ve 3 ilerleyebilir, Task 4 beklemelidir.
- [ ] **Step 6: Commit** `chore(perf): worker CPU ölçüm betiği ve başlangıç değerleri`

---

### Task 2: Cache politikası

**Files:**
- Create: `worker/cache-policy.ts`
- Test: `worker/cache-policy.test.ts`

**Interfaces:**
- Produces:
  - `type Source = "blood" | "next"`
  - `edgeSeconds(method: string, url: URL, status: number, source: Source): number` (0 = saklama)
  - `withCachePolicy(res: Response, seconds: number): Response`

Cache'lenebilir route'lar ve izinli sorgu anahtarları. Listede olmayan yol veya anahtar 0 döner:

| Yol | Anahtarlar |
|---|---|
| `/`, `/hesapla`, `/hesapla/{yıl}`, `/bul`, `/istatistikler/**`, `/rehber`, `/rehber/{slug}` | yok |
| `/hesapla/{yıl}/{marka}` | `sayfa` |
| `/hesapla/{yıl}/{marka}/{model}` | `t` |
| `/bul/{slug}` | `n`, `m` |
| `/api/years/**`, `/api/fx`, `/api/catalog/**` | yok |
| `/sitemap.xml`, `/sitemap-pages.xml`, `/hesapla/sitemap/{id}.xml`, `/robots.txt` | yok |

- [ ] **Step 1: Başarısız testleri yaz**

```ts
const u = (p: string) => new URL(p, "https://tramerli.com");
it.each([
  ["GET",  "/hesapla/2020/bmw/520i", 200, "blood", 21600],
  ["GET",  "/hesapla/2020/bmw/520i", 200, "next", 10800],
  ["HEAD", "/", 200, "next", 10800],
  ["GET",  "/hesapla/2020/bmw/520i?t=2023-05-01:1000", 200, "blood", 21600],
  ["GET",  "/hesapla/2020/bmw/520i?utm_source=x", 200, "blood", 0],
  ["GET",  "/hesapla/2020/bmw?sayfa=2", 200, "next", 10800],
  ["GET",  "/hesapla/2020?_rsc=abc", 200, "next", 0],
  ["GET",  "/hesapla/2020/bmw/yok", 307, "blood", 0],
  ["GET",  "/rehber/yok", 404, "next", 60],
  ["GET",  "/", 500, "next", 0],
  ["POST", "/api/calculate", 200, "blood", 0],
  ["GET",  "/api/og?year=2020", 200, "next", 0],
  ["GET",  "/api/search?sort=price_desc", 200, "next", 0],
  ["GET",  "/api/years", 200, "next", 10800],
  ["GET",  "/bilinmeyen", 200, "next", 0],
] as const)("%s %s %i %s -> %i", (m, p, s, src, want) => expect(edgeSeconds(m, u(p), s, src)).toBe(want));

it("saklanan yanıt: kenarda süreli, tarayıcıda doğrulamalı, Vary korunur", () => {
  const r = withCachePolicy(new Response("x", { headers: { "Cache-Control": "private, no-store", Vary: "rsc" } }), 10800);
  expect(r.headers.get("Cloudflare-CDN-Cache-Control")).toBe("max-age=10800, stale-if-error=0");
  expect(r.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
  expect(r.headers.get("Vary")).toBe("rsc");
});
it("başlıksız yanıtı sezgisel cache'e bırakmaz", () => {
  const r = withCachePolicy(new Response("[]"), 0);
  expect(r.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
  expect(r.headers.get("Cache-Control")).toBe("no-store");
});
it("saklanmayan yanıtın tarayıcı başlığına dokunmaz (og)", () => {
  const r = withCachePolicy(new Response("x", { headers: { "Cache-Control": "public, max-age=21600" } }), 0);
  expect(r.headers.get("Cache-Control")).toBe("public, max-age=21600");
  expect(r.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
});
```

- [ ] **Step 2:** `npx vitest run worker/cache-policy.test.ts`. Beklenen: FAIL (modül yok).
- [ ] **Step 3:** İki fonksiyonu yaz. 404 yalnızca GET/HEAD ve listedeki yol için 60 sn alır.
- [ ] **Step 4:** Testler PASS.
- [ ] **Step 5: Commit** `feat(worker): açık cache politikası`

---

### Task 3: JS girişi ve cache'in açılması (Yayın 1)

**Files:**
- Create: `worker/index.ts`, `worker/index.test.ts`
- Modify: `wrangler.jsonc`, `wrangler.preview.jsonc` (`"main": "worker/index.ts"`, `"cache": { "enabled": true }`)
- Modify: `lib/catalog.ts:20` (`CATALOG_TTL_SECONDS = 10800`, yorumuyla), `app/api/og/route.tsx:19` (TTL eşitliği artık geçerli değil; yorum düzeltilir)

**Interfaces:**
- Consumes: Task 2'nin iki fonksiyonu
- Produces: `createHandler(deps: { next: Fetcher; blood: Fetcher | null }): Fetcher`, `type Fetcher = (req: Request, env: Env, ctx: ExecutionContext) => Promise<Response | null>`

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it("Next yanıtına politikayı uygular", …)          // GET / -> CDN başlığı max-age=10800
it("blood null dönerse Next'e düşer", …)            // gövde Next'ten, kaynak "next", süre 10800
it("blood yanıt verirse Next çağrılmaz", …)         // next spy 0 kez, süre 21600
it("POST gövdesi blood'dan sonra Next'te hâlâ okunur", …) // blood gövdeyi okuyup null döner; next req.text() aynı metni alır
```

- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** `createHandler`'ı yaz; blood'a `req.clone()` verilir. Default export, `../.open-next/worker.js` handler'ını `next`, `null`'ı `blood` olarak bağlar. Test OpenNext çıktısını import etmemelidir, bu yüzden default export ayrı ve ince kalır.
- [ ] **Step 4:** `npm run check` PASS; `npm run build && npx wrangler deploy --dry-run` hatasız.
- [ ] **Step 5: Commit** `feat(worker): OpenNext önüne cache'li giriş`
- [ ] **Step 6: Önizleme deploy'u (kullanıcı onayıyla).** `npx wrangler deploy -c wrangler.preview.jsonc`. Aynı URL'yi iki kez iste:
  - `/hesapla/2020`: ikinci yanıtta `cf-cache-status: HIT`
  - `/hesapla/2020?utm_source=x`, `/api/search?sort=price_desc`: hiçbir zaman HIT değil
  - Site içi bağlantı geçişleri ve geri tuşu tarayıcıda çalışır; RSC yanıtı HTML yerine gelmez
- [ ] **Step 7: Üretim (kullanıcı onayıyla).** Merge sonrası ilk 24 saat atlanır; Task 1 betiğiyle karşılaştırılır. Panelden toplam Worker isteği artışına bakılır, çünkü statik dosya istekleri artık faturalanır. Sonuç kullanıcıya raporlanır.

---

### Task 4: Blood paketi, sorgu döngüsü ve CI

**Files:**
- Create: `blood/package.blood`, `blood/main.blood`, `blood/wire.blood`, `blood/wire_tests.blood`, `worker/blood.ts`, `worker/blood.test.ts`, `worker/wasm.d.ts`
- Modify: `package.json`, `.gitignore` (`/blood/.blood/`, `/blood/dist/`), `.github/workflows/deploy.yml`, `eslint.config.mjs` (`blood/dist/**` ignore)

**Interfaces:**
- Produces (WASM): `handle(input: [u8], mut out: [u8]) -> u32`. Gereken bayt sayısını döner; `out` küçükse hiçbir şey yazmaz.
- Girdi, UTF-8 JSON:

```ts
type BloodInput = {
  method: string; path: string; query: [string, string][]; body: string; now_ms: number;
  assets: { css: string[]; js: string[]; ga_id: string };
  results: Record<string, unknown>[][];   // şimdiye kadar istenen her sorgu için, istenen sırada
};
```

- Çıktı: `u32` (little-endian) başlık uzunluğu, JSON başlık, ardından ham gövde. Başlık şunlardan biri:

```ts
| { kind: "pass" }                                                             // Blood'ın işi değil
| { kind: "query"; statements: { sql: string; params: (string | number)[] }[] }
| { kind: "response"; status: number; headers: [string, string][] }
```

- Produces (Blood): `wire.Input`, `wire.Statement { sql: str, params: Vec<wire.Param> }`, `enum wire.Param { Int(i64) Text(str) }`, `enum wire.Reply { Pass, Query(Vec<Statement>), Page(wire.Response) }`, `wire.Input.rows(i: u64) -> Option<std.json.Cursor>`
- Produces (TS): `createBlood(module: WebAssembly.Module): { run(input: Omit<BloodInput, "results">, db: D1Database): Promise<Response | null> }`

- [ ] **Step 1: Başarısız Blood testlerini yaz** (`wire_tests.blood`): girdi çözme; `Param.Int(5)` için `5`, `Param.Text("a\"b")` için `"a\"b"`; başlık uzunluğunun ilk dört baytta doğru yazılması.
- [ ] **Step 2: Başarısız TS testlerini yaz.** `createBlood`, `handle`'ı taklit eden sahte bir `WebAssembly.Instance` fabrikasıyla test edilir (ikinci, isteğe bağlı parametre `instantiate`):

```ts
it("sorguları db.batch ile çalıştırıp sonuçları sırayla geri verir", …)
it("ikinci turda ilk turun sonuçlarını da korur", …)
it("çıktı arabelleği yetmezse büyütüp aynı girdiyle yeniden çağırır", …)
it("pass için null döner", …)
it("trap'te null döner, blood_trap loglar ve sonraki istekte yeni örnek kurar", …)
it("D1 hatasında 503 ve no-store döner", …)
it("6 turdan fazla sorgu isterse null döner ve blood_loop loglar", …)
```

- [ ] **Step 3:** İki tarafta da FAIL gör: `cd blood && blood test`, `npx vitest run worker/blood.test.ts`.
- [ ] **Step 4:** Uygula. `package.blood`: `name: "tramerli"`, `ffi: Ffi { symbols: ["handle"] }`. `main.blood` şimdilik her istekte `Pass` döner. JS tarafı `__wasm_call_ctors()`'u bir kez çağırır; her çağrıdan sonra `memory.buffer` görünümünü tazeler; `blood_alloc` sonucu 0 ise trap gibi davranır. Yanıt gövdesi WASM belleğinden kopyalanır, görünüm döndürülmez.
- [ ] **Step 5:** `package.json`: `"build:blood": "cd blood && mkdir -p dist && blood build handle --target wasm32-unknown-unknown --emit cdylib -o dist/tramerli.wasm"`; `"check:blood": "cd blood && blood check && blood lint && blood test"`; `build` başına `npm run build:blood &&`, `check` sonuna `&& npm run check:blood`.
- [ ] **Step 6: Gerçek WASM testi** (`worker/blood.test.ts`, `// @vitest-environment node`): `dist/tramerli.wasm` yüklenir, `run` bilinmeyen yol için `null` döner. `check` içinde testlerden önce `build:blood` çalışır.
- [ ] **Step 7: CI.** `deploy.yml`'e "Quality gates"ten önce: `lld` kurulumu ve `wasm-ld --version`; `blood-0.0.23-linux-x86_64.tar.gz` ile `SHA256SUMS.txt`'in `https://github.com/anomalyco/blood/releases/download/v0.0.23/` adresinden indirilmesi; `sha256sum -c`; `PATH`'e ekleme; `blood --version`.
- [ ] **Step 8:** `npm run check` PASS. **Commit** `feat(blood): WASM paketi, D1 sorgu döngüsü ve CI kurulumu`

---

### Task 5: Saf fonksiyonlar

**Files:**
- Create: `blood/tr.blood`, `blood/slug.blood`, `blood/tramer.blood`, `blood/calc.blood`
- Create: `scripts/blood-golden.test.ts`, üretilen `blood/golden_tests.blood`

**Interfaces:**
- Consumes: `lib/format.ts`, `lib/slug.ts`, `lib/share.ts`, `lib/calc.ts` (davranışın kaynağı)
- Produces:
  - `tr.currency(value: i64) -> str`, `tr.percent(ratio: f64) -> str`, `tr.month_year(iso: str) -> str`, `tr.price_validity(from: str, to: str) -> str`, `tr.is_stale(valid_to: str, now_ms: i64) -> bool`
  - `slug.slugify(s: str) -> str`, `slug.assign(items: Vec<slug.Item>) -> Vec<slug.Slugged>`; `Item { code: i64, name: str }`, `Slugged { code: i64, name: str, slug: str }`; çıktı girdi sırasındadır, çakışma `code` sırasına göre çözülür
  - `tramer.Tramer { date: str, amount: i64 }`, `tramer.parse(values: Vec<str>) -> Vec<Tramer>`, `tramer.clamp(items: Vec<Tramer>, vehicle_year: i64, now_ms: i64) -> Vec<Tramer>`, `tramer.serialize(items: Vec<Tramer>) -> str`, `tramer.is_iso_date(s: str) -> bool`
  - `calc.run(price: i64, tramers: Vec<calc.Priced>) -> calc.Outcome`, `calc.series(history: Vec<calc.Month>, tramers: Vec<calc.Priced>) -> Vec<calc.MonthValue>`; `Priced { date: str, price_at_date: i64, amount: f64 }`; alan adları TS ile aynı, snake_case

- [ ] **Step 1: Örnek üreticiyi yaz.** `scripts/blood-golden.test.ts` TS fonksiyonlarını aşağıdaki girdilerle çağırır, her çift için bir Blood `assert` satırı üretir ve `await expect(src).toMatchFileSnapshot("../blood/golden_tests.blood")` ile saklar. Böylece TS davranışı değişirse CI kırılır. Girdiler:
  - para: 0, 999, 1000, 381938, 2560525, 1234567890
  - yüzde: 0, 0.0004, 0.0005, 0.2562, 0.25649999, 0.9995, 1
  - tarih: 12 ayın her biri; aralık sonunda ay, yıl ve 29 Şubat geçişi (`2028-02-01` ile `2028-03-01`)
  - eskilik: kapanıştan 9 gün, 10 gün (tam sınır) ve 11 gün sonrası
  - slug: `ŞAHİN`, `Iğdır İ`, `GIULIA 2.0 200 SPRINT RWD AT`, `---`, `É-CLASS`, boş metin; aynı ada sahip üç farklı kod; adı başka bir çakışmanın türetilmiş slug'ına eşit olan kod
  - tramer: `2023-02-29:5`, `2024-02-29:5`, `2023-05-01:`, `2023-05-01:1e3`, `2023-05-01:-1`, `2023-05-01:1.5`, `:5`, `x`, 11 geçerli kayıt
  - hesap: boş liste, oran tam 1, 1'den büyük, `price_at_date` 0, `.5` yuvarlama sınırı; seri için son ay kuralı
- [ ] **Step 2:** `npx vitest run scripts/blood-golden.test.ts -u`, sonra `cd blood && blood test golden_tests.blood`. Beklenen: FAIL (tanımlar yok). `Number("")` 0 ve `Number("1e3")` 1000 verir; örnek dosyadaki sonuç neyse Blood ona uyar.
- [ ] **Step 3:** Dört modülü uygula. Tarihler UTC'dir (Workers'ta yerel saat UTC). Örnek üretici `TZ=UTC` ile çalışır.
- [ ] **Step 4:** `blood test` PASS, `blood lint` temiz.
- [ ] **Step 5: Commit** `feat(blood): biçimlendirme, slug, tramer ve hesap, TS örnekleriyle eşit`

---

### Task 6: HTML yazıcısı ve sayfa iskeleti

**Files:**
- Create: `blood/html.blood`, `blood/html_tests.blood`, `blood/shell.blood`, `blood/shell_tests.blood`

**Interfaces:**
- Produces:
  - `html.text(mut out: std.bytes.Bytes, s: str)` ve `html.attr(mut out: std.bytes.Bytes, s: str)`: `& < > " '` kaçırır
  - `html.raw(mut out: std.bytes.Bytes, s: str)`: yalnızca sabit metin için
  - `html.json(mut out: std.bytes.Bytes, json: str)`: `<` karakterini `\u003c` yapar
  - `shell.Head { title: str, description: str, path: str, og_image: str }`
  - `shell.open(mut out: std.bytes.Bytes, head: shell.Head, assets: wire.Assets)`, `shell.close(mut out: std.bytes.Bytes)`

- [ ] **Step 1: Başarısız testleri yaz.** `html.text("<b>&\"'")` için `&lt;b&gt;&amp;&quot;&#39;`; `html.json("{\"a\":\"</script>\"}")` çıktısında `</script>` yok; `og_image` içindeki `&` `&amp;` olur; `ga_id` boşken çıktıda `googletagmanager` yok, doluyken gtag betiği ve `gtag('config', …)` var.
- [ ] **Step 2:** `blood test` FAIL.
- [ ] **Step 3:** Uygula. `shell.open` sırası: `<html lang="tr" class="h-full antialiased">`, meta'lar, CSS bağlantıları, ikonlar (`/favicon.ico`, `/icon.svg`, `/apple-icon.png`), modül betikleri, `<body class="min-h-full flex flex-col">`, site JSON-LD'si (`app/layout.tsx:46`), üst alan. Meta kümesi canlı sayfadakiyle aynı: description, canonical, `og:title|description|url|site_name|locale|image|image:width|image:height|type`, `twitter:card|title|description|image`. Üst ve alt alanın işaretlemesi `components/SiteHeader.tsx` ve `SiteFooter.tsx`'ten birebir alınır.
- [ ] **Step 4:** PASS. **Commit** `feat(blood): kaçışlı HTML yazıcısı ve sayfa iskeleti`

---

### Task 7: Sorgular ve hesaplama API'si

**Files:**
- Create: `blood/query.blood`, `blood/calculate.blood`, `blood/calculate_tests.blood`, `worker/calculate.parity.test.ts`
- Modify: `blood/main.blood`

**Interfaces:**
- Produces:
  - `query.brands(year)`, `query.models(year, brand)`, `query.current_price(b, m, y)`, `query.model_years(b, m)`, `query.price_history(b, m, y)`, `query.prices_by_year(b, m)`, `query.fx()`, `query.price_at(b, m, y, date)`, `query.earliest_price(b, m, y)`; hepsi `-> wire.Statement`, sayılar `i64`
  - `calculate.Valuation`: `CalcOut` alanlarıyla (`lib/catalog-service.ts:40`), `@derive(std.Json)`
  - `calculate.needs(b, m, y, tramers) -> Vec<wire.Statement>` ve `calculate.finish(…) -> calculate.Step`; `enum Step { More(Vec<wire.Statement>), Done(Option<Valuation>) }`

SQL metinleri `lib/db.ts`'tekilerle aynıdır. Tek fark: ayrı "son dönem" sorgusu yerine `period = (SELECT MAX(period) FROM insurance_prices)` kullanılır, böylece bir D1 turu eksilir.

- [ ] **Step 1: Başarısız eşitlik testini yaz** (`// @vitest-environment node`). `makeTestD1` ile iki marka, slug'ı çakışan modeller, üç aylık fiyat ve FX kurulur. Aynı istek TS `POST` handler'ına (`getDb` mock'lanır) ve gerçek WASM'a verilir; durum kodu ile `JSON.parse` edilmiş gövde eşit olmalıdır (Blood `0` yerine `0.0` yazar, metin karşılaştırılmaz):

```ts
const base = { brand_code: 3, model_code: 520, year: 2020 };
const cases = [
  base, { ...base, tramers: [{ date: "2026-05-10", amount: 10000 }] },
  { ...base, tramers: [{ date: "1999-01-01", amount: 10000 }] },            // en eski fiyata düşer, uyarı verir
  { ...base, tramers: [{ date: "2026-05-10", amount: 1e9 }] },               // 0'a sıkışır
  { ...base, tramers: [{ date: "2026-05-10", amount: 1500.75 }] },
  { ...base, model_code: 999999 },                                           // 404
  { ...base, year: "2020" }, { ...base, tramers: [{ date: "2023-02-29", amount: 1 }] },
  { ...base, tramers: [{ date: "2026-05-10", amount: -1 }] }, {}, null,       // 400
  { ...base, tramers: Array(51).fill({ date: "2026-05-10", amount: 1 }) },   // 400, ayrı mesaj
];
```

  Ayrıca: bozuk JSON gövdesi 400; 65536 bayttan büyük `content-length` 400; TS handler `null` gövdede 500 veriyorsa Blood 400 verir ve bu fark testte açıkça yazılır.
- [ ] **Step 2: Eşzamanlılık testini yaz:** farklı araçlar için aynı WASM örneğinde 20 paralel istek; her yanıt kendi aracının fiyatını taşır.
- [ ] **Step 3:** FAIL gör.
- [ ] **Step 4:** Uygula. İlk tur: güncel fiyat, fiyat geçmişi ve her tramer için `price_at`. En eski fiyat yalnızca bir `price_at` boşsa ve bir kez istenir. `main.blood` `POST /api/calculate`'i buraya yönlendirir.
- [ ] **Step 5:** PASS. **Commit** `feat(blood): /api/calculate`

---

### Task 8: React adası

**Files:**
- Create: `islands/main.tsx`, `islands/islands.css`, `islands/main.test.tsx`, `vite.islands.config.ts`, `scripts/write-assets.mjs`
- Modify: `lib/useTramerCalculation.ts`, `components/VehicleCalculator.tsx`, `lib/analytics.ts` ve bu üçünün testleri (analytics için yeni test), `package.json`, `.gitignore` (`/worker/generated/`)

**Interfaces:**
- Produces:
  - Yeni isteğe bağlı prop `initialResult?: CalcResult` (`VehicleCalculator`) ve `initialResult?: CalcResult | null` (`useTramerCalculation`)
  - Sayfa sözleşmesi: `<div data-island="vehicle-calculator">…yedek HTML…</div>` ve hemen ardından `<script type="application/json" data-island-props>`; JSON `VehicleCalculatorProps` biçimindedir
  - `worker/generated/assets.json`: `{ css: string[]; js: string[]; ga_id: string }`, yollar `/_b/` ile başlar

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it("initialResult varsa açılışta istek atmaz ve sonucu hemen verir", …)       // calculate 0 kez
it("tramer değişince istek atar; başa dönünce de günceli hesaplar", …)
it("initialResult dolu tramerlerle geldiyse onResult'ı bir kez çağırır", …)   // GA 'hesapla' olayı korunur
it("araç değişirse initialResult kullanılmaz", …)
it("ada, gömülü JSON'la bağlanır ve fiyatı gösterir", …)
it("bozuk JSON'da yedek HTML yerinde kalır", …)
it("GA olayı dataLayer'a gider", …)   // window.dataLayer'a arguments benzeri ["event","hesapla",{…}] eklenir
```

- [ ] **Step 2:** FAIL gör.
- [ ] **Step 3:** Uygula.
  - `lib/analytics.ts`: `sendGAEvent`, yalnızca Next'in `GoogleAnalytics` bileşeni yüklüyken çalışır. Yerine `window.dataLayer?.push(arguments)` yapan yerel bir yardımcı gelir; iki ortamda da çalışır. `NEXT_PUBLIC_GA_ID` koruması kalır, Vite'ta `define` ile verilir.
  - `VehicleCalculator` içindeki `next/link` düz `<a>` olur.
  - `islands.css`: `app/globals.css` içeriğini, `@source "../blood/**/*.blood"` satırını ve `@fontsource/ibm-plex-sans` latin + latin-ext 400/500/600/700 dosyalarını alır; `--font-ibm-plex-sans` değişkenini tanımlar.
  - Vite çıktısı `.open-next/assets/_b/`, dosya adları hash'li, `manifest: true`. `write-assets.mjs` manifestten `assets.json` üretir; giriş manifestte yoksa hata verir.
  - `vite` doğrudan devDependency olur (kilitli sürüm 8.1.0); `@fontsource/ibm-plex-sans` eklenir. `build` sonuna `vite build -c vite.islands.config.ts && node scripts/write-assets.mjs` eklenir (OpenNext assets klasörünü silip yeniden yarattığı için ondan sonra çalışmalıdır).
- [ ] **Step 4:** `npm run check` PASS; `npm run build` sonrası `assets.json` dosyaları diskte var ve hiçbir ada paketi `next/` içermiyor.
- [ ] **Step 5: Commit** `feat(islands): hesaplayıcı adası; açılıştaki hesaplama isteği kaldırıldı`

---

### Task 9: Araç sayfası

**Files:**
- Create: `blood/leaf.blood`, `blood/leaf_tests.blood`, `worker/leaf.parity.test.tsx`
- Modify: `blood/main.blood`

**Interfaces:**
- Consumes: `query.*`, `calculate.*`, `shell.*`, `html.*`, `slug.assign`, `tramer.*`, `tr.*`, Task 8'in sayfa sözleşmesi
- Produces: `leaf.reply(input: wire.Input) -> wire.Reply`

Route yalnızca `GET`/`HEAD` ve `/hesapla/{4 rakam}/{[a-z0-9-]+}/{[a-z0-9-]+}` ile eşleşir; gerisi `Pass`. Sorgu turları: markalar; modeller; güncel fiyat, model yılları, geçmiş, yıllara göre fiyat, FX ve tramer fiyatları; gerekirse en eski fiyat.

- [ ] **Step 1: Başarısız eşitlik testini yaz.** Task 7'nin veri kurulumuyla, aynı URL için Next sayfası (`renderToStaticMarkup(await Page(…))` ve `generateMetadata`) ile WASM çıktısı karşılaştırılır:
  - eşit: title, description, canonical, bütün `og:*` ve `twitter:*` değerleri, JSON-LD nesneleri (Product ve BreadcrumbList), H1 ve H2 metinleri, `main` içindeki bağlantıların sıralı `href` listesi, "Araç değeri hakkında" bölümünün metni
  - bilinen fark: adanın içi. Yedek HTML'deki `/hesapla` bağlantısı karşılaştırmadan çıkarılır
  - URL'ler: `t` yok; geçerli `t`; bozuk `t`; 11 adet `t`; araç yılından eski `t`; tek model yılı olan araç; 40 modelli markada ilk, orta ve son model
- [ ] **Step 2: Davranış testlerini yaz:**

```ts
it("bilinmeyen modelde 307 ile marka sayfasına gider", …)     // location: /hesapla/2020/bmw
it("bilinmeyen markada 307 ile /hesapla/2020/yok'a gider", …)
it("fiyat JavaScript olmadan gövdede görünür", …)              // yedek HTML'de "₺1.650.000"
it("adında </script>, & ve tırnak olan model sayfayı bozmaz", …) // jsdom ile ayrıştır: H1 metni tam, script sayısı değişmez
it("gömülü props VehicleCalculator ile hata vermeden çizilir", …)
it("yarıda kesilmiş sonuç listesi yanıt değil sorgu üretir", …)
```

- [ ] **Step 3:** FAIL gör.
- [ ] **Step 4:** Uygula. İşaretleme ve sınıflar `app/hesapla/[year]/[brand]/[model]/page.tsx`, `Breadcrumbs`, `YearSwitcher`, `ValuationCard` ve `ResultCard`'dan birebir alınır. Komşu model penceresi `page.tsx:89-105` ile aynı, sınır 18. Yedek HTML: değer kartı, boş tramer kartı ve grafik için React çıktısıyla aynı yükseklikte yer. Yanıta `next.config.ts`'teki dört güvenlik başlığı eklenir.
- [ ] **Step 5:** `npm run check` PASS. **Commit** `feat(blood): araç sayfası`

---

### Task 10: Route anahtarı ve yayın (Yayın 2)

**Files:**
- Modify: `worker/index.ts`, `worker/index.test.ts`, `wrangler.jsonc`, `wrangler.preview.jsonc`, `worker-configuration.d.ts` (`wrangler types` ile), `CLAUDE.md`, `README.md`

**Interfaces:**
- Consumes: `createBlood` (Task 4), `assets.json` (Task 8)
- Produces: Worker değişkeni `BLOOD_ROUTES`, virgülle ayrılmış: `leaf`, `calculate`. Üretimde başlangıç değeri `""`.

- [ ] **Step 1: Başarısız testleri yaz:** `BLOOD_ROUTES=""` iken Blood hiç çağrılmaz; `"leaf"` iken araç sayfası Blood'a, `/api/calculate` Next'e gider; bilinmeyen değer yok sayılır; Blood trap ederse araç sayfası Next'ten 200 döner.
- [ ] **Step 2:** FAIL gör, uygula, PASS gör.
- [ ] **Step 3:** `CLAUDE.md` ve `README.md`: `blood/` ve `worker/` yapısı, komutlar, gerekli araçlar (Blood 0.0.23, Clang 16+, `wasm-ld`), cache süreleri ve `BLOOD_ROUTES` ile geri dönüş. "ISR yok" bölümü yeni duruma göre düzeltilir.
- [ ] **Step 4: Commit** `feat(worker): Blood route anahtarı`
- [ ] **Step 5: Önizleme (kullanıcı onayıyla)**, `BLOOD_ROUTES=leaf,calculate`. En az 200 gerçek araç URL'sinde canlı site ile önizlemenin title, canonical, JSON-LD ve fiyatı karşılaştırılır: fark 0. Tarayıcıda mobil ve masaüstü: ada bağlanırken sayfa zıplamaz, tramer ekleme, grafik, ₺/$ geçişi ve paylaşım çalışır, konsol temizdir.
- [ ] **Step 6: Üretim (kullanıcı onayıyla).** Önce `BLOOD_ROUTES=""` ile yayın, sonra `calculate`, sonra `leaf`. Geri dönüş: değeri boşaltıp yeniden deploy.
- [ ] **Step 7: Karar noktası.** Son deploy'dan 24 saat sonra başlayan iki tam gün ölçülür. Rapor: Blood araç sayfasının CPU P50'si (hedef 5 ms altı, route kırılımından), günlük toplam CPU-saniye (başlangıç 4.386), `blood_trap` ve `blood_loop` sayısı, 5xx oranı. Kalan sayfalara geçilip geçilmeyeceğine kullanıcı karar verir.
