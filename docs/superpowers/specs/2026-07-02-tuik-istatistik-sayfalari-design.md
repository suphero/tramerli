# TÜİK Oto İstatistik Sayfaları — Tasarım

**Tarih:** 2026-07-02
**Durum:** Onaylandı (implementasyon planları öncesi)
**Kapsam:** İki repo — `tramerli-ingest` (veri) + `tramerli` (sayfalar). Tek spec, iki plan
(D1 göçü emsali): **Plan 1: ingest**, **Plan 2: frontend**. Planlar sırayla yürür.

## Problem

Türkiye'nin aylık oto piyasası hacim verileri (kaç araç trafiğe kaydoldu, kaç araç el
değiştirdi) resmî ve ücretsiz yayında ama hiçbir yerde temiz, takip edilebilir sayfalar olarak
sunulmuyor — TÜİK portalı JS-only SPA, bültenler dağınık. Tramerli için bu, roadmap'teki
"gazeteci/forum backlink mıknatısı" fırsatı: kaynak-gösterilebilir, aylık tazelenen,
çıpa-içi (resmî veri) istatistik sayfaları.

## Stratejik bağ

- **Çıpa-içi:** resmî TÜİK verisi, açık atıf izniyle (Yasal Uyarı: kaynak göstererek izinsiz
  yeniden kullanım serbest) — güven konumlandırmasıyla birebir uyumlu.
- **Backlink mıknatısı:** gazeteci/forum "aylık satış/devir rakamı" ararken varılacak sayfa.
- **Guardrail:** sayfalar bilgi/istatistik konumunda; değerleme aracına *cevap-sonrası*
  çapraz link verir, "tramer sorgulama" ve hukuki değer kaybı kümesine hiç değinmez.
- Finder'a girmez (ulusal/tip düzeyi; per-model değil) — ayrı yaşar.

## Amaç

TÜİK SDMX API'sinden aylık **yeni kayıt** ve **devir** serilerini (taşıt türü kırılımıyla)
D1'e otomatik akıt; `/istatistikler` hub'ı + iki metrik sayfasıyla yayınla.

## Kapsam dışı (YAGNI)

- **ODMD** — PDF çıkarımı riskli, lisans belirsiz (araştırma 2026-07-02); ancak marka-bazlı
  perakende gerekirse yeniden değerlendirilir.
- **İl kırılımı** (devir serisi 81 il taşıyor) ve **markaya göre kayıt**
  (`DF_MOTORLU_KARA_TASIT_MARKA_V2`) — v1 Türkiye toplamı; Gelecek bölümüne bakınız.
- `kayit_silinen` metriği UI'da gösterilmez (tabloya yazılır — bedava geliyor).
- Grafik kütüphanesi değişikliği yok — mevcut recharts deseni; "recharts→SVG" ayrı roadmap işi.

## Doğrulanmış veri erişimi (bootstrap 2026-07-02 — canlı test edildi)

- **Token:** `POST https://giris.tuik.gov.tr/realms/web/protocol/openid-connect/token`,
  form alanları `grant_type=password`, `client_id=nsi-ws-consumer`, `api_key={TUIK_API_KEY}`.
  Token ömrü **300 sn** → her cron koşusunda taze token.
- **Veri:** `GET https://nsiws.tuik.gov.tr/rest/data/TR,{DATAFLOW},/all` +
  `Authorization: Bearer {token}` + **`Accept: application/vnd.sdmx.data+json; version=1.0`**
  (versiyonsuz Accept 400/406 verir — sabitlenmiş gereksinim).
- **Dataflow'lar:**
  - `DF_MOTORLU_KARA_TASIT_KAYDI_V1` — yeni kayıt + kaydı silinen; 2005-01→güncel; ~217KB.
  - `DF_MOTORLU_KARA_TASIT_DEVRI_YAPILAN_V3` — devir; 2010-01→güncel; il kırılımlı; ~2.7MB.
- **SDMX-JSON çözümleme kuralları:**
  - `AY` boyutu: yalnız tekil aylar (`M01`…`M12`) alınır; `M01_xx` kümülatifler atlanır.
  - Devir'de `REF_AREA=TR` (Türkiye) filtrelenir (diğer 81 değer il).
  - `INDICATOR`: `U_TKYMKTS`→`yeni_kayit`, `U_TKSMKTS`→`kayit_silinen`; devir dataflow'unda
    tek indicator→`devir`.
  - `ARAC_TUR` kod eşlemesi: `_T`→`toplam`, `1`→`otomobil`, `2`→`minibus`, `3`→`otobus`,
    `4`→`kamyonet`, `5`→`kamyon`, `6`→`motosiklet`, `7`→`ozel_amacli`, `9`→`traktor`.
  - `TIME_PERIOD` `YYYY-MM` → `period = YYYY*100+MM`.
- **Tazelik:** bülten gecikmesi ~15-16 gün (Mayıs 2026 verisi mevcut, `prepared` bugün);
  portal "yayından 30 dk içinde güncellenir" diyor.
- **Fixture'lar:** gerçek yanıtlar `tramerli-ingest/test-support/fixtures/tuik-kayit.json` ve
  `tuik-devir.json` olarak kaydedildi — Plan 1 testlerinin temeli. (Devir fixture'ı 2.7MB;
  plan isterse teste özel kırpılmış türevi üretir, ham dosya referans kalır.)
- **Secret:** `TUIK_API_KEY` — lokalde `tramerli-ingest/.dev.vars`'ta mevcut; prod'a
  `wrangler secret put TUIK_API_KEY` ile girilecek (EVDS_API_KEY düzeni).

## Kararlar (onaylı yön)

1. TÜİK-only v1; SDMX REST üzerine kurulur (bülten scrape yolu yok — JS-only SPA + WAF).
2. Tek spec, iki plan; veri sözleşmesi (D1 tablosu) iki planın arayüzü.
3. `INSERT OR REPLACE` (CPI'ın append-only'sinin aksine: TÜİK sayıları sonraki bültenlerde
   revize edilebilir; resmî revizyon yansımalı).
4. UI v1: `toplam` + `otomobil` odaklı; taşıt türü mini tablosu tüm türleri gösterir.
5. **Tek çatı (2026-07-02 revizyonu):** ayrı `/istatistikler` hub'ı YOK — `/bul` hub'ı
   "Piyasa" çatısına dönüşür (bölüm 1: Araç Bulucu listeleri — mevcut 4 preset; bölüm 2:
   Türkiye oto istatistikleri kartları). Header linki "Araç Bulucu" → **"Piyasa"**.
   URL'ler değişmez (`/bul/*` SEO'su ve paylaşım linkleri korunur).

## Mimari

### Veri sözleşmesi — D1 (yeni tablo; migration `tramerli` reposunda `d1/migrations/`)

```sql
CREATE TABLE vehicle_stats (
  metric       TEXT    NOT NULL,  -- 'yeni_kayit' | 'devir' | 'kayit_silinen'
  vehicle_type TEXT    NOT NULL,  -- 'toplam' | 'otomobil' | ... (yukarıdaki eşleme)
  period       INTEGER NOT NULL,  -- YYYYMM
  value        INTEGER NOT NULL,
  PRIMARY KEY (metric, vehicle_type, period)
);
```

### Plan 1 — Ingest (`tramerli-ingest` + migration `tramerli`'de)

- **Önce migration:** `vehicle_stats` tablosu `tramerli` reposunda `d1/migrations/0003_vehicle_stats.sql`
  olarak eklenir ve prod D1'e uygulanır (migration'lar o repoda yaşar; Plan 1'in ilk görevi —
  ingest yazmadan tablo var olmalı).
- `src/tuik.ts` (cpi.ts kalıbı — saf fonksiyonlar):
  - `fetchTuikToken(apiKey, fetchJson)` → token (test edilebilir; fetch enjekte).
  - `parseSdmxStats(body, mapping)` → `{ metric, vehicleType, period, value }[]` — AY/REF_AREA/
    INDICATOR/ARAC_TUR kuralları burada; saf, fixture'la test edilir.
  - Dataflow başına mapping sabitleri (`TUIK_DATAFLOWS` tablosu).
- `src/write.ts`: `writeVehicleStats(db, rows)` — `INSERT OR REPLACE`, değişen satır sayısını
  döner (log için "X yeni/güncellenen").
- `run.ts`: TSB+EVDS akışının yanına TÜİK adımı; `TUIK_API_KEY` yoksa `skipped` (EVDS deseni).
  Günlük cron mevcut (`23 5 * * *`) — dokunulmaz.
- `index.ts` Env'e `TUIK_API_KEY: string` eklenir; log satırı: kaç dönem/satır yazıldı.
- **Manuel tetik ucu (plan eklemesi):** `POST /__run` — Bearer `TUIK_API_KEY` korumalı fetch
  handler; tüm ingest'i çalıştırıp status JSON döner. Prod ilk dolumu ve ops yeniden-koşuları
  için (cron CLI'dan tetiklenemiyor).
- Hata: token/fetch/parse hatası o kaynağı atlar, loglar, diğer kaynaklar etkilenmez; ertesi
  gün yeniden dener (TSB deseni).

### Plan 2 — Frontend (`tramerli`)

- **Rotalar:** `/istatistikler/yeni-kayit` ve `/istatistikler/ikinci-el-devir` (metrik
  sayfaları; ayrı istatistik hub'ı YOK — çatı `/bul`). Hepsi `force-dynamic`; sorgular
  `cached()` 6s TTL (mevcut desen).
- **Sorgu katmanı:** `lib/db.ts`'e `vehicleStatsSeries(db, metric, vehicleType, fromPeriod)` ve
  `vehicleStatsLatestBreakdown(db, metric)`; `lib/catalog.ts`'e cached sarmalayıcılar.
- **Metrik sayfası içeriği:** son ay büyük sayı + MoM/YoY değişim (formatSignedPercent);
  36 aylık seri grafiği (recharts, ValueChart deseninde yeni `StatsChart`); taşıt türü mini
  tablosu (son ay, tüm türler); "Kaynak: TÜİK, Motorlu Kara Taşıtları · {dönem}" damgası;
  kısa metodoloji notu; değerleme aracına cevap-sonrası çapraz link (`/hesapla`, `/bul`).
- **Çatı hub (`/bul` revizyonu):** sayfa "Piyasa" çatısı olur — title/H1 "Araç piyasası:
  listeler ve istatistikler" ("Araç Bulucu" adı, listeler bölümünün başlığı olarak yaşar —
  keyword korunur); mevcut 4 preset kartının altına "Türkiye oto istatistikleri" bölümü:
  iki metrik kartı (son ay değeri + MoM değişim) → metrik sayfalarına link. Veri yoksa
  bölüm gizlenir (hub kırılmaz).
- **Breadcrumb:** metrik sayfaları mantıksal çatıya bağlanır: Ana sayfa → Piyasa (`/bul`) →
  sayfa (BreadcrumbList JSON-LD gerçek URL'lerle).
- **SEO:** her sayfada canonical + `Dataset` JSON-LD (TÜİK atıflı) + `sitemap-pages.xml`'e
  ekleme; başlıklar niyet-uyumlu ("Türkiye'de aylık ikinci el araç devir istatistikleri" vb.).
- **Keşfedilebilirlik:** `SiteHeader`'daki "Araç Bulucu" linki **"Piyasa"** olur (`/bul`);
  ilgili rehberlerden çapraz link.
- **Boş veri durumu:** seri boşsa sayfa 404 değil, "veri hazırlanıyor" durumu gösterir (Plan 1
  prod'da koştuktan sonra pratikte oluşmaz; lokal dev için Plan 2'de fixture'dan türetilmiş
  lokal seed adımı bulunur).

## Veri akışı

```
[TÜİK SDMX API] ──(günlük cron, tramerli-ingest)──► D1 vehicle_stats
   token (300sn) → 2 dataflow GET → parseSdmxStats → INSERT OR REPLACE

[/bul çatı + /istatistikler/*] ──(force-dynamic + cached 6s)──► lib/db.ts vehicle_stats sorguları
   son ay + MoM/YoY + 36 ay seri + tür kırılımı → sayfa + Dataset JSON-LD
```

## Hata yönetimi

- Ingest: kaynak-bazlı izolasyon (TÜİK hatası TSB/EVDS'yi etkilemez); `skipped`/hata loglanır;
  günlük cron doğal retry. Parse guard'ları: bilinmeyen kod → satır atlanır (sessiz, loglu).
- Frontend: D1 hatası/boş seri → "veri hazırlanıyor" bloğu (sayfa 500 vermez); MoM/YoY için
  önceki dönem yoksa alan gizlenir.

## Test

- Ingest: `parseSdmxStats` gerçek fixture'la (tekil-ay seçimi, TR filtresi, kod eşleme, period
  dönüşümü, kümülatif atlaması); `writeVehicleStats` better-sqlite3 ile (REPLACE davranışı,
  değişen-satır sayacı); `fetchTuikToken` mock fetch ile; `run.ts` entegrasyonu mevcut
  run.test.ts desenine eklenir.
- Frontend: sorgu fonksiyonları (test şemasına `vehicle_stats` eklenir), sayfa render +
  metadata + JSON-LD testleri, boş-veri durumu testi.
- Uçtan uca: Plan 1 sonunda prod cron koşusu logla doğrulanır (gerçek anahtar hazır);
  Plan 2 sonunda preview'da sayfalar gerçek D1 verisiyle görülür.

## Fazlama

1. **Plan 1 — ingest:** migration (tramerli reposunda) + tuik.ts + write + run entegrasyonu +
   secret + prod'da ilk dolum.
2. **Plan 2 — frontend:** sorgular + sayfalar + SEO + header linki + lokal seed.

## Gelecek (bu spec'te değil)

- İl bazlı devir sayfaları (`REF_AREA` 81 il hazır) — programatik SEO ağacı adayı.
- Markaya göre yeni kayıt (`DF_MOTORLU_KARA_TASIT_MARKA_V2`) — marka hub'larına veri.
- ODMD marka-bazlı perakende (koşullu; lisans + PDF çıkarımı çözülürse).
- Yakıt türü kırılımı (`DF_MOTORLU_KARA_TASIT_YAKIT_CINSI_V4`) — EV trend sayfası.

## Açık noktalar

- SDMX API rate limit belgelenmemiş — cron günde 1×2 çağrı; muhafazakâr backoff yeterli.
- API anahtarı sohbette paylaşıldı — kullanıcı isterse portalden yeniletir; secret düzeni değişmez.
