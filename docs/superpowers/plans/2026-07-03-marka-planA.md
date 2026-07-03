# Markaya Göre Kayıt — Plan A: Ingest

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** MARKA akışını `brand_stats` tablosuna aylık yazmak (56 marka + `_T`/`_O`), backfill dahil.

**Spec:** `docs/superpowers/specs/2026-07-03-marka-kayit-design.md` (Plan A + Probe + Eksiksizlik güvencesi — bağlayıcı).

**Bağlam:** Desen tamamen kurulu — `provinceRowsFromSdmx`/`PROVINCE_FLOWS`/`writeProvinceStats`/izole koşu/`fetchTuikFlowWithFallback` (SDMX birincil + portal yedek) mevcut ve kanıtlı. Fixture HAZIR: `test-support/fixtures/tuik-marka.json` (portal, gerçek; 58 MARKA değeri, 2005-01→2026-05, UNIT PN/PT).

## Global Constraints

- MARKA boyutlu satırlar: `_T` ve `_O` DAHİL yazılır; UNIT=PN filtresi + çift-sayım guard'ı; kümülatif AY eleme; metric sabit `kayit_marka`.
- **Bütünlük pini (spec):** fixture'da bilinen bir dönem için `Σ(56 marka) + _O == _T` (± yuvarlama) testi.
- Mevcut TÜM testler değişmeden; il akışları davranışı aynen.
- TDD + `npm test` + `tsc --noEmit`; commit footer `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

---

### Task 1: Migration + parser + yazım + koşu (TDD)

**Repolar:** tramerli (migration) + tramerli-ingest (branch `marka-kayit`)

- [ ] **Migration `0006_brand_stats.sql`** (tramerli, main'e commit — PUSH YOK): spec'teki SQL aynen; `wrangler d1 migrations apply tramerli --local` ve `--remote` (additive; içerik doğrulanarak). Frontend test şema yükleyicilerine (6 dosya) `0006` eklenir; `test-support/schema.sql`'e (ingest) DDL mirror'ı.
- [ ] **Parser:** `brandRowsFromSdmx(body, flow)` — provinceRowsFromSdmx'in MARKA-boyutlu eşi; `BrandRow = { metric, code, period, value }`; `BRAND_FLOWS = [{ dataflow: "DF_MOTORLU_KARA_TASIT_MARKA_V2", metric: "kayit_marka", unitMeasure: "PN" }]`. Ortak yardımcılar (sdmxContext/obsPeriodValue) yeniden kullanılır; UNIT guard'ı aynen.
- [ ] **Yazım:** `writeBrandStats` (INSERT OR REPLACE, chunked, sentinel metric:code:period).
- [ ] **Koşu:** BRAND_FLOWS döngüsü izole try/catch (il desenine paralel); `TuikStatus.brands: { metric, rows, error? }[]`; index.ts log satırına marka alanı; fetch `fetchTuikFlowWithFallback` üzerinden.
- [ ] **Testler (kırmızı önce):** fixture'dan 58 kod (\_T/\_O dahil), TR100-benzeri pin (bilinen markanın bilinen ayı — fixture'dan türet, literal + türetme yorumu), PT eleme kanıtı, **Σ+\_O==\_T bütünlük pini**, sentinel, izolasyon (marka hatası il/TR yazımını düşürmez — gerçek sqlite state ile), idempotens.
- [ ] Gates + commit(ler).

### Task 2: Deploy + backfill + doğrulama

- [ ] Merge --no-ff → main, push, CI watch green.
- [ ] `/__run` (RUN_TOKEN, .dev.vars); status'ta `brands` alanı + source.
- [ ] Prod: `SELECT COUNT(*), COUNT(DISTINCT brand_code), MIN(period), MAX(period) FROM brand_stats` → beklenti ≈ 58 × 257 ≈ 14.9k satır, 200501→202605.
- [ ] Lokal: `scripts/backfill-local.mjs`'e marka akışı eklenir; lokal sayılar ≈ prod; rapora yaz.
