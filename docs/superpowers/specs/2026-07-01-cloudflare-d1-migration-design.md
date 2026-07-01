# Backend + Postgres → tek Next.js Worker + Cloudflare D1

**Tarih:** 2026-07-01
**Durum:** Tasarım onaylandı (uygulama planı bekleniyor)
**Branch:** `cloudflare-d1-migration` (frontend); backend değişiklikleri ayrı branch'te.

## Amaç (drivers)

Kullanıcının seçtiği öncelik sırası: **sadelik / az operasyon**, **edge performansı**, **ölçek
(SEO sayfaları)**. Maliyet birincil sürücü *değil* (Cloudflare ücretli hesap zaten alındı).

Bugün üç ayrı çalışan parça var: Next.js Worker (Cloudflare) → Go API (ayrı host) → Postgres
(ayrı host). Hedef: **Go API sunucusunu ve Postgres'i tamamen emekliye ayırmak**; veriyi
Cloudflare **D1**'e, API mantığını da hâlihazırda deploy edilen **Next.js Worker**'ın içine almak.

## Amaç dışı (YAGNI)

- Go veri pipeline'ını yeniden yazmak. Pipeline olgun (TSB arşiv polling, revizyon seçimi, CPI);
  hiçbir yerde "host" edilmiyor, yalnız CI'da çalışıyor. **Go olarak kalır.**
- ISR / durable cache (R2 + D1 KV cache) mimarisi. Bu spec veriyi D1'e taşır; cache stratejisi
  (`open-next.config.ts` read-only static cache) bugünkü haliyle kalır. R2/D1-cache upgrade'i ayrı iş.
- Yeni ürün özelliği. Bu saf bir altyapı taşımasıdır; kullanıcıya görünür davranış **birebir aynı**
  kalmalı (aynı sayfalar, aynı hesap sonuçları, aynı slug'lar/URL'ler).

## Seçilen mimari — Option A: tek Worker + D1

```
Bugün:  Tarayıcı ─HTTP→ Next.js Worker ─HTTP→ Go API ─→ Postgres
        Server components ─HTTP(+CATALOG_PROXY_KEY)→ Go API

Sonra:  Tarayıcı → Next.js Worker → /api/* route handler ┐
        Server components ───────────────────────────────┼→ env.DB (D1 binding)
        Sitemap'ler ─────────────────────────────────────┘
        Go pipeline → (GitHub Actions) → wrangler d1 → D1
```

Tek Worker, tek deploy. Server component'ler ve sitemap'ler D1'i **doğrudan** (HTTP hop'suz)
sorgular; tarayıcıya bakan uçlar **same-origin** route handler olur.

### Reddedilen alternatifler
- **Option B — ayrı API Worker + D1.** Go API'nin birebir TS Worker karşılığı; frontend eskisi gibi
  bir URL çağırır. Temiz API sınırı ama iki Worker + server-component'lerden hâlâ HTTP hop. Sadelik
  hedefine A kadar hizmet etmiyor.
- **Option C — Postgres'i tut, Hyperdrive ile bağlan.** "Veriyi Cloudflare'a taşımak" değil;
  yönetilen Postgres maliyeti ve operasyonu sürer. Sadelik/konsolidasyon hedefiyle çelişir. Elendi.

## Bölüm 1 — Veri katmanı (D1)

### Şema
Postgres şeması (`tramerli-backend/migrations/0001_init.up.sql`) D1'e birebir aynalanır. Tablolar:
`years`, `brands`, `brand_years`, `models`, `model_years`, `insurance_prices`, `cpi_index`,
`source_files`. Dialekt deltaları:

| Postgres | D1 (SQLite) |
|----------|-------------|
| `BIGINT` (price) | `INTEGER` (SQLite INTEGER 64-bit) |
| `DOUBLE PRECISION` (cpi idx) | `REAL` |
| `SERIAL PRIMARY KEY` (source_files.id) | `INTEGER PRIMARY KEY AUTOINCREMENT` |
| `DATE` (valid_from/to) | `TEXT` `YYYY-MM-DD` (kronolojik sıralanır, string karşılaştırma = tarih karşılaştırma) |
| `TIMESTAMPTZ DEFAULT now()` | `TEXT DEFAULT (datetime('now'))` |

Tüm PK'ler ve indeksler korunur: `idx_models_brand (brand_code)`,
`idx_insurance_prices_period (period)`. **İndeksler D1 satır-okuma faturası ve gecikme için
kritik** (aşağıda Riskler).

### Boyut ve headroom
- `insurance_prices` ≈ **6.2M satır** (~75 ay × ~79k), her satır birkaç integer + bir bigint.
- İndeksli tahmini boyut **~300–400 MB** — D1'in **10 GB/DB** limitinin çok altında.
- Büyüme: ayda ~79k satır (~5 MB). Yıllarca headroom.

### İlk yükleme (seed)
6.2M satır tek `wrangler d1 import` işlemine sığmaz. Strateji: **period başına ayrı SQL dosyası**
(~79k satır/dosya) üretip sırayla `wrangler d1 execute --remote --file=...` ile yükle. Bir kerelik.
Dimension tabloları (years/brands/models/junctions) küçük, tek dosyada. Yükleme sonrası satır
sayıları Postgres'e karşı doğrulanır (Cutover'a bak).

## Bölüm 2 — API katmanı (Next.js içinde)

### Route handler'lar (tarayıcıya bakan uçlar)
`lib/api.ts`'in bugün `NEXT_PUBLIC_API_URL`'e yaptığı çağrılar **same-origin** route handler'lara
döner. Yeni uçlar (`app/api/`):

| Route | Bugünkü backend karşılığı |
|-------|---------------------------|
| `GET /api/years` | `GET /years` |
| `GET /api/years/[year]/brands` | `GET /years/{year}/brands` |
| `GET /api/years/[year]/brands/[brand]/models` | `GET /years/{year}/brands/{brand}/models` |
| `POST /api/calculate` | `POST /calculate` |
| `GET /api/catalog/[year]/[brand]/[model]/prices` | fiyat geçmişi (grafik) |

`lib/api.ts` base URL'i same-origin (`/api`) olur; `NEXT_PUBLIC_API_URL` gereksizleşir.

### Server component + sitemap D1 erişimi
`lib/catalog.ts`'in bugün `API_INTERNAL_URL`'e yaptığı HTTP fetch'ler **doğrudan D1 sorgusuna**
döner. D1 binding OpenNext üzerinden `getCloudflareContext().env.DB` ile alınır. Yeni bir veri
erişim katmanı (`lib/db.ts`) tüm SQL sorgularını barındırır (bugün `internal/db/store.go`'nun
karşılığı): katalog, fiyat geçmişi, arama, yıl özeti, CPI.

### Go → TS'e taşınan mantık
- **Valuation math** (`internal/domain/calc.go` → `lib/calc.ts`): `Calculate` + `CalculateSeries`.
  Saf aritmetik; birebir port. `math.Round` → JS `Math.round` (yarıyı yukarı yuvarlama farkına
  dikkat: Go `math.Round` sıfırdan uzağa yuvarlar; fiyatlar pozitif olduğundan sonuç aynı).
- **Slug** (`internal/domain/slug.go` + `internal/api/slug.go` → `lib/slug.ts`): `Slugify` (Türkçe
  transliterasyon) + deterministik collision çözümü ("en küçük `code` bare slug'ı alır; diğerleri
  `-<code>` eki"). URL üretimi ve slug→kayıt çözümü artık frontend'de.

### Silinen konfigürasyon (sadelik kazancı)
Frontend artık başka origin'e gitmediği için şunlar kalkar: `NEXT_PUBLIC_API_URL`,
`API_INTERNAL_URL`, `CATALOG_PROXY_KEY` (datacenter-IP WAF hilesi), backend'de
`CORS_ALLOWED_ORIGINS`. `wrangler.jsonc`'ye `d1_databases` binding'i eklenir.

### Arama sorgusu (en karmaşık port)
`internal/db/store.go`'daki `SearchVehicles`. Postgres-özel tek şeyler `$N::type` cast'leri ve
`price::numeric / st.price` — D1'de `?` parametreleri + native float bölme ile yok olur.
`retention_*` sıralaması: en güncel period ile 12-ay önceki period arasında self-join + CPI iki
skaları ile reel değişim; SQLite'ta ifade edilebilir. `price_*` sıralaması düz. CPI window mantığı
(`latestCommonPeriod`, `CPIIndex`) `lib/db.ts`'e taşınır.

## Bölüm 3 — Pipeline & veri güncelleme (Go, CI'da kalır)

- Go pipeline'a **SQLite renderer** eklenir (`internal/pipeline`): mevcut `RenderSelfContained`
  mantığının SQLite dialekti. `COPY ... FROM stdin` → çok-satırlı `INSERT`; `ON CONFLICT DO NOTHING`
  SQLite'ta da var. Period başına **idempotent `DELETE period + INSERT`** korunur — bugünkü
  re-migration modeli (`period=YYYYMM` re-migration anahtarı) aynen sürer.
- Günlük CI:
  - `data-update.yml`: yeni/revize ay tespiti (mevcut `cmd/fetchbuild` mantığı, değişmez) → yeni
    ay SQL'i `wrangler d1 execute --remote --file=...` ile D1'e yüklenir.
  - `cpi-update.yml`: yeni CPI period → aynı şekilde D1'e.
- Şema değişiklikleri için `wrangler d1 migrations`. Go tarafındaki `cmd/migrate`, `internal/migrate`,
  `schema_migrations` executor'ı **emekli** (D1 kendi migration mekanizmasını kullanır).

## Bölüm 4 — Yerel geliştirme (değişiyor)

Bugün compose'da `next dev` Alpine'da `SKIP_CLOUDFLARE_DEV=1` ile koşuyor; workerd (dolayısıyla
D1 binding) Alpine/musl'da çalışmıyor. Karar: **yerel dev host'a (mac/glibc) taşınır.**

- `docker-compose.yml`'den **Postgres + backend servisleri kaldırılır**. Frontend tek servis kalır;
  pratikte compose'a gerek kalmaz (host'ta `npm run dev`).
- Yerel dev: host'ta `next dev` + OpenNext dev binding'leri (`initOpenNextCloudflareForDev()`,
  `SKIP_CLOUDFLARE_DEV` kaldırılır) + **yerel D1** (miniflare SQLite), bir dump'tan seed'lenir.
- Yerel D1 seed script'i: prod D1'den (veya bir sabit örnek dump'tan) küçük bir alt küme yükler.
- `Makefile` hedefleri güncellenir: `db-up`/`migrate`/`verify` Postgres yerine yerel D1'e karşı
  çalışır ya da emekli edilir; `migrate-build` (raw xlsx → veri) Go tool olarak kalır.
- Her iki repo'nun `CLAUDE.md`'si + kök `CLAUDE.md` yeni dev akışıyla güncellenir.

## Bölüm 5 — Brand-hub CPU düzeltmesi (bu spec'e dahil)

D1 network hop'unu kaldırır ama `/hesapla/[year]/[brand]` (`force-dynamic`) sınırsız model listesi
**render** CPU'sunu çözmez — bu React SSR maliyeti, veri kaynağından bağımsız. Bu taşıma zaten bu
sayfaları elden geçirdiği için aynı anda:
- Brand-hub model listesi **sayfalanır/limitlenir** (ilk N model + "tümünü gör" ya da sayfalı),
  böylece tek istekte render edilen satır sayısı Worker CPU bütçesinde kalır.
- Referans: `memory/tramerli-worker-cpu-bounded-lists` (leaf düzeltildi, brand hub latent).

## Bölüm 6 — Backend repo'nun akıbeti

`tramerli-backend` **pipeline-only** repo'ya döner:
- **Kalır:** `cmd/pipeline`, `cmd/fetchbuild`, `cmd/fetchcpi`, `internal/excel`, `internal/pipeline`
  (+ yeni SQLite renderer), `internal/dataupdate`, `internal/domain` (Slugify Go tarafında da
  kalabilir; pipeline referansı için).
- **Emekli:** `cmd/api`, `cmd/migrate`, `internal/api`, `internal/db`, `internal/migrate`,
  `Dockerfile` (API image), `docker-compose` backend servisi.
- Backend `CLAUDE.md` yeni rolü yansıtacak şekilde güncellenir.

## Bölüm 7 — Cutover planı

Trafik düşük / lansman öncesi (monetizasyon yok), big-bang uygun ve düşük riskli:
1. D1 DB oluştur, şema + tüm veri seed'le.
2. **Parite doğrulaması:** satır sayıları ve örnek sorgular (yıl/marka/model sayıları, birkaç
   `calculate` senaryosu, birkaç arama presetı) D1 ↔ Postgres birebir eşleşmeli. `make verify`
   karşılığı bir D1 doğrulama script'i.
3. Frontend'i D1'e çevir (route handler + server-component D1 katmanı), staging'de doğrula
   (`npm run preview` / wrangler).
4. Deploy; smoke test (ana sayfa, bir hesapla-leaf, bir bul-preset, sitemap).
5. Go API + Postgres host'larını kapat. Backend repo'yu pipeline-only'ye indir.

## Bölüm 8 — Riskler ve önlemler

- **D1 satır-okuma faturası/gecikme.** En riskli sorgu `/bul` araması: en güncel period'un ~79k
  satırını sort için tarar. Önlem: preset (filtresiz) sonuçları ve yıl özetlerini **cache'le**
  (Cache API / KV; bugün Go'da 24h in-memory cache zaten var, davranış korunur). İndeksler şart.
- **İlk seed batch'leme.** 6.2M satır tek işlemde gitmez → period başına dosya (yukarıda). Bir kerelik.
- **D1 olgunluğu.** Görece genç ürün; limitler (per-query response boyutu, row-read) izlenir.
  Sorgular LIMIT'li ve indeksli tutulur; büyük tam-tablo taramasından kaçınılır.
- **Cutover sırasında iki veri kaynağı.** Kısa süreli Postgres+D1 paralel; parite doğrulamasıyla
  kapatılır. Big-bang olduğu için pencere kısa.
- **Yuvarlama pariteleri.** `calculate` sonuçları Go ile birebir eşleşmeli; TS port'u Go testleriyle
  aynı senaryolara karşı test edilir (aşağıda).

## Bölüm 9 — Test stratejisi

- **Birim (Vitest):** `lib/calc.ts` ve `lib/slug.ts`, Go testlerinin (`calc_test.go`,
  `calc_series_test.go`, `slug_test.go`) senaryoları birebir taşınarak — özellikle
  ratio-clamp, series-son-ay eşitliği, slug collision.
- **D1 sorgu testleri:** miniflare yerel D1'e karşı `lib/db.ts` sorguları (katalog, arama,
  retention math, yıl özeti) — `internal/db/*_test.go` senaryolarının karşılığı.
- **Parite testi:** cutover öncesi D1 ↔ Postgres örnek sorgu karşılaştırması (script).
- **Smoke:** `npm run preview` ile Worker'da uçtan uca (ana sayfa, hesapla-leaf, bul-preset,
  sitemap-shard).

## Kilitlenen kararlar

- Mimari: **Option A** (tek Next.js Worker + D1).
- Pipeline: **Go, CI'da kalır** (SQLite renderer eklenir).
- Yerel dev: **host'a taşınır**; compose Postgres/backend emekli.
- Brand-hub CPU düzeltmesi: **bu spec'e dahil**.
- Cutover: **big-bang** (düşük trafik).
