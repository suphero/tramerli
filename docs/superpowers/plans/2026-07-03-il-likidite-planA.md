# İl Likidite — Plan A: Ingest (kayit + park akışları)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `province_stats`'a iki yeni metrik: `kayit` (KAYDI_YAPILAN_IL_V2) ve `park` (ILLER_V3), UNIT_MEASURE=PN filtresiyle; backfill dahil.

**Spec:** `docs/superpowers/specs/2026-07-03-il-likidite-design.md` (Plan A + Probe bulguları — bağlayıcı).

**Repo:** `/Users/suphero/Projects/suphero/tramerli/tramerli-ingest`, branch `il-likidite`. Migration GEREKMEZ (tablo metrik-boyutlu). Gerçek fixture'lar HAZIR: `test-support/fixtures/tuik-kayit-il.json` (3,4MB) ve `tuik-park-il.json` (4MB) — canlı API'den bugün alındı.

## Global Constraints

- Mevcut devir davranışı ve TÜM mevcut testler DEĞİŞMEDEN geçer.
- UNIT_MEASURE boyutu olan akışta yalnız `PN` satırları; `PT` (yüzde) ELENİR — testte pinli.
- ARAC_TUR `_T`, REF_AREA ≠ TR, AY kümülatif eleme kuralları aynen (park akışında AY zaten tekil).
- Yazım idempotent; sentinel (metric, code, period) üçlüsünde; il adımı hataları TR yazımını düşürmez, akış başına izole.
- Her task: TDD (kırmızıyı GÖR) + `npm test` + `npx tsc --noEmit` → commit (footer `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`).

---

### Task 1: Parser genelleştirme (TDD)

**Files:** Modify `src/tuik.ts`, `src/tuik.test.ts` (dosya adını repodan doğrula)

**Interfaces:**
- İl akışı konfig tipi: `type ProvinceFlow = { dataflow: string; metric: string; unitMeasure?: string }`;
  sabit `PROVINCE_FLOWS: ProvinceFlow[]` = devir (mevcut dataflow, metric "devir"),
  kayit (`DF_MOTORLU_KARA_TASIT_KAYDI_YAPILAN_IL_V2`, metric "kayit", unitMeasure "PN"),
  park (`DF_MOTORLU_KARA_TASIT_ILLER_V3`, metric "park", unitMeasure "PN").
- `provinceRowsFromSdmx(body, flow: ProvinceFlow): ProvinceRow[]` — `ProvinceRow`'a `metric: string`
  eklenir; `flow.unitMeasure` verilmişse UNIT_MEASURE boyutu o değere eşit olmayan gözlemler atlanır
  (boyut yoksa filtre uygulanmaz — devir akışı böyle).

- [ ] **Step 1: Kırmızı testler** (İstanbul pinleri için önce fixture'dan gerçek değer çıkar —
  `node` tek-satırlıklarıyla; SAYI literal'i + türetme yorumu yaz, placeholder YASAK):
  - kayit fixture: 81 il, TR yok, TR100 var; bilinen bir (period, value) pini; **PT eleme kanıtı**:
    UNIT filtresi olmadan satır sayısı > PN-filtreli satır sayısı (ya da PT'li bir gözlemin çıktıda
    OLMADIĞI somut assert).
  - park fixture: 81 il; TR100 için bilinen (period, value) pini; son dönem 202512.
  - devir regresyonu: mevcut devir testleri DEĞİŞMEDEN; `provinceRowsFromSdmx(devir, devirFlow)`
    çıktısına `metric: "devir"` alanı geldi — mevcut assert'ler alan-bazlıysa dokunma, toEqual
    kullananlara yalnız `metric` alanı eklenir (davranış değişikliği DEĞİL, tip genişlemesi).
- [ ] **Step 2: FAIL gör → Step 3: Implement → Step 4: PASS → Step 5: Commit**
  `feat(tuik): il akışları konfigürasyonlu — kayit + park (PN filtresiyle)`.

---

### Task 2: Yazım + koşu (TDD)

**Files:** Modify `src/write.ts`, `src/run.ts`, testleri; `test-support/schema.sql` zaten province_stats içeriyor (kontrol et).

**Interfaces:**
- `writeProvinceStats(db, rows: ProvinceRow[])` — metric satırdan; sentinel anahtarı
  `metric:code:period`; chunk deseni aynı.
- `run.ts`: `PROVINCE_FLOWS` döngüsü — HER akış kendi fetch + parse + write'ını İZOLE try/catch'te
  yapar (devir'in mevcut fetch'i zaten var; kayit/park YENİ fetch çağrılarıdır — token yeniden
  kullanımı mevcut desenle). `TuikStatus.provinces: { metric: string; rows: number; error?: string }[]`
  (mevcut `provinceRows`/`provinceError` alanlarının yerini alır — index.ts log satırı buna uyarlanır).
- Testler: akış-başına izolasyon (kayit fetch'i patlarsa devir + park + TR yazımı sürer);
  sentinel metric-dahil (aynı code+period farklı metric ÇAKIŞMAZ — pozitif test); idempotens.

- [ ] TDD adımları (kırmızı → yeşil) → Commit `feat(ingest): kayit + park il akışları koşuda — akış başına izole yazım`.

---

### Task 3: Deploy + backfill + doğrulama

- [ ] `il-likidite` → main merge (--no-ff), push; CI İZLE (`gh run watch ... --exit-status`).
- [ ] Backfill: `.dev.vars` RUN_TOKEN ile `POST https://tramerli-ingest.harunsokullu.workers.dev/__run`;
  yanıttaki provinces alanını rapora yaz.
- [ ] Prod doğrulama (frontend repo dizininden):
  `npx wrangler d1 execute tramerli --remote --command "SELECT metric, COUNT(*) n, COUNT(DISTINCT province_code) iller, MIN(period) ilk, MAX(period) son FROM province_stats GROUP BY metric"`
  — beklenti: devir (mevcut, değişmemiş) + kayit ≈ 81×~252 (ilk 200501, son 202512) + park ≈ 81×252.
- [ ] Lokal doldurma: `scripts/backfill-local.mjs`'i çok-akışlı hale getir (üç fixture'dan üç metrik)
  ve frontend repo dizininde `--local` uygula; lokal sayılar ≈ prod. Rapora yaz.
