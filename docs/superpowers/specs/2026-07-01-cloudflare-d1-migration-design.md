# Backend + Postgres → tek Next.js Worker + Cloudflare D1

**Tarih:** 2026-07-01
**Durum:** Tasarım onaylandı (uygulama planı bekleniyor)
**Branch:** `cloudflare-d1-migration` (frontend); backend değişiklikleri ayrı branch'te.

## Amaç (drivers)

Kullanıcının seçtiği öncelik sırası: **sadelik / az operasyon**, **edge performansı**, **ölçek
(SEO sayfaları)**. Maliyet birincil sürücü *değil* (Cloudflare ücretli hesap zaten alındı).

Bugün üç ayrı çalışan parça var: Next.js Worker (Cloudflare) → Go API (ayrı host) → Postgres
(ayrı host) + GitHub Actions'ta günlük çalışan Go veri pipeline'ı. Hedef: **Go API sunucusunu,
Postgres'i ve GitHub Actions pipeline'ını tamamen emekliye ayırmak** — `tramerli-backend` repo'su
**komple arşivlenir**. Veri Cloudflare **D1**'e; API mantığı hâlihazırda deploy edilen **Next.js
Worker**'ın içine; aylık veri güncelleme de bir **Cloudflare Cron Trigger Worker**'ına taşınır.
Sonuç: her şey Cloudflare-native, host yok, GitHub Actions yok, Go yok.

## Amaç dışı (YAGNI)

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
        Ingestion Worker (Cron Trigger, aylık) ──────────→ env.DB (aynı D1)
```

Trafiği tek Next.js Worker karşılar; server component'ler ve sitemap'ler D1'i **doğrudan**
(HTTP hop'suz) sorgular, tarayıcıya bakan uçlar **same-origin** route handler olur. Veri güncelleme
ayrı, küçük bir **scheduled ingestion Worker**'ında yaşar (trafik sunmaz, cron ile çalışır, aynı D1
binding'ini paylaşır). İki Worker da scale-to-zero, sıfır host/operasyon — "tek platform" bozulmaz.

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

### İlk yükleme (seed) — mevcut migration'lardan, bir kerelik
Geçmiş 75 ayın verisi `tramerli-backend/migrations/*_data_*.up.sql` içinde **zaten üretilmiş ve
doğru**. İlk seed bunları yeniden kullanır ama migration dosyalarını elle parse etmek yerine (iki
dialekt, temp-table, `ON CONFLICT` — kırılgan) **kanıtlanmış migrate yolunu** kullanır: migration'lar
son bir kez atılabilir compose Postgres'e uygulanır (`make migrate`, bugün çalışıyor), sonra her tablo
tab-ayrımlı metin olarak dışa aktarılır (`psql \copy <tablo> TO STDOUT` — migration'lardaki COPY ile
aynı format, `\N`=NULL) ve saf bir dönüştürücü ile çok-satırlı `INSERT`'e çevrilir. `insurance_prices`
period başına dosyaya bölünür (~79k satır/dosya), sırayla `wrangler d1 execute --file=...` ile
yüklenir (D1 batch limitleri içinde). Bu **atılabilir bir adım** — kalıcı yaşamaz; xlsx yeniden parse
edilmez. Postgres bu aşamada hâlâ ayakta olduğundan satır sayıları ve örnek sorgular **birebir
Postgres'e karşı** doğrulanır (Cutover'a bak). Sonuç: TS xlsx-parser'ın sorumluluğu yalnızca
**ileriye dönük ayda bir yeni dosya**; geçmiş, kanıtlanmış veriden gelir.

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

## Bölüm 3 — Veri güncelleme (Cloudflare Cron Trigger Worker, TS)

Günlük GitHub Actions + Go pipeline yerine, **scheduled bir ingestion Worker** gelir. Frontend
repo'sunda ayrı bir alt-dizin (`workers/ingest/`), kendi `wrangler.jsonc`'si, aynı D1 DB'sine
binding, ve `[triggers] crons` ile günlük cron. Sorumlulukları (Go `cmd/fetchbuild` + `cmd/fetchcpi`
karşılığı):

- **TSB aylık veri:** arşiv endpoint'inden yeni/revize ayı tespit et. Ay→sorgu eşlemesi
  (`?Year=Y&MonthId=M`, **`MonthId = dataMonth + 1`**, Aralık takvim yılını devreder) `internal/
  dataupdate`'ten birebir taşınır. "Bu revizyon zaten yüklü mü?" kontrolü artık `migrations/` yerine
  **D1 `source_files` tablosundan** okunur (year/month/revision zaten orada) — daha temiz.
- **xlsx parse (TS):** yeni ayın `.xlsx`'i indirilir ve SheetJS (`xlsx` npm) ile parse edilir
  (`internal/excel/reader.go` + `filename.go` / `SelectLatestRevisions` karşılığı: en yüksek
  revizyonu seç). Bir ay = bir dosya (~4 MB, ~79k satır).
- **D1 yazımı — idempotent, period başına:** `DELETE FROM insurance_prices WHERE period=?` → chunk'lı
  `INSERT` (D1 bound-parametre limitleri için batch'leme; `db.batch()`), yeni dimension/junction'lar
  `INSERT ... ON CONFLICT DO NOTHING`, `source_files` upsert. Bugünkü `period=YYYYMM` re-migration
  modeli birebir korunur (bir ayı yeniden yüklemek güvenli).
- **CPI (EVDS):** TCMB EVDS serisi `TP.GENENDEKS.T1` fetch edilir (`cmd/fetchcpi` karşılığı, saf
  HTTP GET + JSON), yeni period varsa `cpi_index`'e upsert. `EVDS_API_KEY` bir Worker secret
  (`wrangler secret put EVDS_API_KEY`).
- **Şema:** `wrangler d1 migrations` ile yönetilir (Go `cmd/migrate` / `internal/migrate` /
  `schema_migrations` emekli).

Cron zamanlaması bugünküyle aynı ruhta (günlük); veri aylık değiştiği için cron son ~3 ayı kontrol
eder ve yalnız yeni/revize period bulursa yazar (mevcut `-months 3` davranışı). Worker CPU/bellek
limitleri için Riskler'e bak.

## Bölüm 4 — Yerel geliştirme (değişiyor)

Bugün compose'da `next dev` Alpine'da `SKIP_CLOUDFLARE_DEV=1` ile koşuyor; workerd (dolayısıyla
D1 binding) Alpine/musl'da çalışmıyor. Karar: **yerel dev host'a (mac/glibc) taşınır.**

- `docker-compose.yml`'den **Postgres + backend servisleri kaldırılır**. Frontend tek servis kalır;
  pratikte compose'a gerek kalmaz (host'ta `npm run dev`).
- Yerel dev: host'ta `next dev` + OpenNext dev binding'leri (`initOpenNextCloudflareForDev()`,
  `SKIP_CLOUDFLARE_DEV` kaldırılır) + **yerel D1** (miniflare SQLite), bir dump'tan seed'lenir.
- Yerel D1 seed script'i: prod D1'den (veya bir sabit örnek dump'tan) küçük bir alt küme yükler.
- Kök `Makefile` + `docker-compose.yml` **emekli** (Postgres/backend/`migrate`/`migrate-build`
  hedefleri artık yok; raw xlsx yerel akışı backend'le birlikte arşivlenir). Kök `tramerli/`
  klasörü pratikte yalnız frontend repo'yu + statik mockup'ları tutar.
- Frontend `CLAUDE.md` + kök `CLAUDE.md` yeni (tek repo, tek platform) akışıyla güncellenir.

## Bölüm 5 — Brand-hub CPU düzeltmesi (bu spec'e dahil)

D1 network hop'unu kaldırır ama `/hesapla/[year]/[brand]` (`force-dynamic`) sınırsız model listesi
**render** CPU'sunu çözmez — bu React SSR maliyeti, veri kaynağından bağımsız. Bu taşıma zaten bu
sayfaları elden geçirdiği için aynı anda:
- Brand-hub model listesi **sayfalanır/limitlenir** (ilk N model + "tümünü gör" ya da sayfalı),
  böylece tek istekte render edilen satır sayısı Worker CPU bütçesinde kalır.
- Referans: `memory/tramerli-worker-cpu-bounded-lists` (leaf düzeltildi, brand hub latent).

## Bölüm 6 — Backend repo'nun akıbeti: komple arşiv

`tramerli-backend` **tamamen arşivlenir** (GitHub'da read-only archive; silinmez — geçmiş/referans
için durur). Yeni sistemde hiçbir parçası çalışmaz:
- API sunucusu (`cmd/api`, `internal/api`, `internal/db`), migrate executor (`cmd/migrate`,
  `internal/migrate`), Dockerfile, CI workflow'ları (`data-update.yml`, `cpi-update.yml`, `ci.yml`)
  — hepsi emekli.
- Pipeline mantığı (`internal/dataupdate` ay↔sorgu eşlemesi, `internal/excel` xlsx/revizyon
  kuralları, `cmd/fetchcpi` EVDS) **TS'e taşınır** (Bölüm 3, ingestion Worker). Go kodu referans
  kaynağı olarak arşivde kalır ama artık çalıştırılmaz.
- Geçmiş verinin kendisi (`migrations/*_data_*.up.sql`) ilk seed için bir kez kullanılır (Bölüm 1),
  sonra D1 tek doğruluk kaynağıdır.

## Bölüm 7 — Cutover planı

Trafik düşük / lansman öncesi (monetizasyon yok), big-bang uygun ve düşük riskli:
1. D1 DB oluştur, şema + tüm veri seed'le.
2. **Parite doğrulaması:** satır sayıları ve örnek sorgular (yıl/marka/model sayıları, birkaç
   `calculate` senaryosu, birkaç arama presetı) D1 ↔ Postgres birebir eşleşmeli. `make verify`
   karşılığı bir D1 doğrulama script'i.
3. Frontend'i D1'e çevir (route handler + server-component D1 katmanı), staging'de doğrula
   (`npm run preview` / wrangler).
4. Ingestion Worker'ı deploy et; bir cron çalıştırmasını manuel tetikleyip (`wrangler` scheduled
   test) yeni ayı D1'e yazdığını ve idempotent olduğunu doğrula.
5. Frontend'i deploy et; smoke test (ana sayfa, bir hesapla-leaf, bir bul-preset, sitemap).
6. Go API + Postgres host'larını kapat. `tramerli-backend` repo'sunu **arşivle**.

## Bölüm 8 — Riskler ve önlemler

- **D1 satır-okuma faturası/gecikme.** En riskli sorgu `/bul` araması: en güncel period'un ~79k
  satırını sort için tarar. Önlem: preset (filtresiz) sonuçları ve yıl özetlerini **cache'le**
  (Cache API / KV; bugün Go'da 24h in-memory cache zaten var, davranış korunur). İndeksler şart.
- **xlsx parse Worker'da (en dikkat edilecek yeni risk).** Bir xlsx'i Worker içinde SheetJS ile
  parse etmek bellek (128 MB) ve CPU (paid scheduled Worker'da `limits.cpu_ms` ile 5 dk'ya kadar)
  yer. ~4 MB dosya / ~79k satır sınırda ama olası. **Risk azaltıcı:** geçmiş 75 ay xlsx'ten değil,
  hazır migration'lardan seed'lenir (Bölüm 1) → parser yalnız ayda bir yeni dosyayla test edilir; bir
  ay patlarsa tek ay etkilenir. **Fallback:** parser Worker limitine takılırsa aynı TS ingestion kodu
  bir Node scheduled job (küçük CF Container ya da geçici olarak GitHub Action) olarak koşabilir —
  Go'ya dönmeden.
- **D1 toplu yazım limitleri.** ~79k satırlık aylık ekleme tek statement'a sığmaz (SQLite bound-param
  ve D1 batch limitleri) → chunk'lı `db.batch()`. Bir kerelik seed de period başına dosyayla batch'li.
- **İlk seed hacmi.** 6.2M satır tek `wrangler d1 import`'a sığmaz → period başına dosya, sırayla
  (yukarıda). Bir kerelik, atılabilir script.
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

- Mimari: **Option A** (Next.js Worker trafiği karşılar + D1).
- Veri güncelleme: **Cloudflare Cron Trigger Worker (TS)** — `workers/ingest/`, ayrı Worker,
  aynı D1. GitHub Actions + Go pipeline emekli.
- Backend repo: **komple arşiv** (pipeline-only değil). Pipeline mantığı TS'e taşınır.
- İlk seed: mevcut `migrations/*_data_*.up.sql`'ten bir kerelik dönüştürme (xlsx yeniden parse yok).
- Yerel dev: **host'a taşınır**; compose + kök Makefile emekli.
- Brand-hub CPU düzeltmesi: **bu spec'e dahil**.
- Cutover: **big-bang** (düşük trafik).
