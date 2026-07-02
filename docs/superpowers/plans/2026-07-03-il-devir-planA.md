# İl Bazlı Devir — Plan A: Veri Katmanı (migration + ingest)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** TÜİK devir akışındaki 81 il serisini `province_stats` tablosuna aylık yazmak ve geçmişi doldurmak.

**Architecture:** Migration `0005` tramerli reposunda (paylaşılan D1); parser genişlemesi + yazım + koşu adımı tramerli-ingest reposunda (`/Users/suphero/Projects/suphero/tramerli/tramerli-ingest`). Deploy artık GitHub Actions (push→test→wrangler deploy).

**Spec:** `docs/superpowers/specs/2026-07-03-il-bazli-devir-design.md` (Plan A bölümü).

## Global Constraints

- İl satırları YALNIZ devir akışından, YALNIZ `ARAC_TUR = toplam` için; AY kümülatif eleme (`M01_xx` atla) ve dönem kuralları TR yoluyla birebir aynı.
- TR satırlarının mevcut `vehicle_stats` davranışı DEĞİŞMEZ; mevcut ingest testleri DEĞİŞMEDEN geçer.
- Yazım idempotent (`INSERT OR REPLACE`) + çakışma sentineli (distinct(code, period) ≠ satır sayısı → yazmadan throw).
- İl adımı hatası TR yazımını düşürmez (ayrı try/catch; status'ta raporlanır).
- tramerli-ingest branch: `il-devir`; tramerli'de migration doğrudan main'e commit'lenebilir (yalnız SQL dosyası). Commit footer: `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`. TDD: kırmızıyı GÖR.

---

### Task 1: Migration 0005 (tramerli reposu) + lokal/prod uygulama

**Files:**
- Create: `/Users/suphero/Projects/suphero/tramerli/tramerli/d1/migrations/0005_province_stats.sql`

- [ ] **Step 1: Dosya:**

```sql
-- TÜİK devir akışındaki il (NUTS-3 REF_AREA) serileri. TR toplamı vehicle_stats'ta
-- kalır; bu tablo yalnız il satırlarını tutar (şimdilik metric='devir').
CREATE TABLE province_stats (
  metric        TEXT    NOT NULL,
  province_code TEXT    NOT NULL,
  period        INTEGER NOT NULL,
  value         INTEGER NOT NULL,
  PRIMARY KEY (metric, province_code, period)
);
```

- [ ] **Step 2: Uygula + doğrula:**

```bash
cd /Users/suphero/Projects/suphero/tramerli/tramerli
npx wrangler d1 migrations apply tramerli --local
npx wrangler d1 migrations apply tramerli --remote
npx wrangler d1 execute tramerli --remote --command "SELECT name FROM sqlite_master WHERE name='province_stats'"
```

- [ ] **Step 3: Commit (main):** `git add d1/migrations/0005_province_stats.sql && git commit -m "feat(d1): province_stats tablosu — il bazlı devir (0005)"` (footer'la). PUSH ETME — kullanıcı push'lar (CI deploy tetiklenir; migration deploy'dan bağımsız zaten uygulandı).

---

### Task 2: Parser — il satırları (tramerli-ingest, TDD)

**Files:**
- Modify: `src/tuik.ts`, `test/tuik.test.ts` (mevcut test dosyası adını repoda doğrula)

**Interfaces:**
- `parseSdmxStats` dönüşüne EK alan (mevcut alanlar aynen):
  `provinceRows: { code: string; period: number; value: number }[]`
  — devir-dışı akışlarda ve REF_AREA boyutu olmayan akışlarda boş dizi.
- Kurallar: `REF_AREA !== "TR"` olan her seri; `ARAC_TUR` eşlemesi `toplam` olanlar;
  AY `M01-M12` tekilleri (kümülatif `_` içerenler atlanır); period = YYYYMM int.

- [ ] **Step 1: Kırmızı testler** (gerçek fixture `test-support/fixtures/tuik-devir.json` ile):

```ts
it("devir fixture'ından il satırları üretir (81 il, TR hariç)", () => {
  const out = parseSdmxStats(devirFixture, /* mevcut çağrı imzasıyla */);
  const codes = new Set(out.provinceRows.map((r) => r.code));
  expect(codes.size).toBe(81);
  expect(codes.has("TR")).toBe(false);
  expect(codes.has("TR100")).toBe(true); // İstanbul
});

it("il satırı değeri fixture'la birebir (İstanbul, bilinen bir dönem)", () => {
  const out = parseSdmxStats(devirFixture, ...);
  const ist = out.provinceRows.filter((r) => r.code === "TR100");
  expect(ist.length).toBeGreaterThan(24); // uzun seri
  // Fixture'dan ELLE OKUNMUŞ bir (period, value) çifti pinle — placeholder bırakma:
  // fixture'ı script'le aç, TR100 + toplam + tekil bir ay için gerçek değeri yaz.
  // örn: expect(ist.find((r) => r.period === 202501)?.value).toBe(<fixture'dan>);
});

it("kayit fixture'ında REF_AREA... (akış il üretmiyorsa boş)", () => {
  const out = parseSdmxStats(kayitFixture, ...);
  // kayit akışında da REF_AREA varsa spec gereği YALNIZ devir yazılacak —
  // parser il satırlarını her akışta üretebilir; hangi akışın yazılacağına
  // run katmanı karar verir. Bu testte yalnız tip/şekil doğrulanır.
  expect(Array.isArray(out.provinceRows)).toBe(true);
});
```

  (İmza/fixture yükleme biçimini mevcut test dosyasından aynen al; pinlenecek değeri
  fixture'tan `node -e` ile çıkar ve SAYI olarak yaz.)

- [ ] **Step 2: Kırıldığını gör → Step 3: Implement** — mevcut seri döngüsünde REF_AREA
  değeri `TR` olmayan + `toplam` türü satırları `provinceRows`'a ekle (TR yolu aynen).
  **Step 4: Tüm testler (eskiler dahil) PASS → Step 5: Commit** `feat(tuik): il (REF_AREA) satırları parse ediliyor`.

---

### Task 3: Yazım + koşu + deploy + backfill (tramelri-ingest, TDD)

**Files:**
- Modify: `src/write.ts`, `src/run.ts`, ilgili testler (`test/write.test.ts`, `test/run.test.ts` — adları repodan doğrula), `test-support/schema.sql` (province_stats DDL'i 0005 ile birebir ekle)

**Interfaces:**
- `writeProvinceStats(db, rows: { code; period; value }[]): Promise<number>` — metric sabit `'devir'`; chunked `INSERT OR REPLACE INTO province_stats (metric, province_code, period, value)`; sentinel: `new Set(rows.map(r => code+':'+period)).size !== rows.length` → throw (yazmadan).
- `run.ts`: devir akışı işlendikten sonra ayrı try/catch bloğunda `writeProvinceStats`; `TuikStatus`'a `provinceRows: number` (yazılan satır) ve hata halinde `provinceError: string`.

- [ ] **Step 1: Kırmızı testler:** write (idempotent iki koşu aynı satır sayısı; sentinel throw; chunk sınırı PARAM_LIMIT deseniyle), run (il hatası TR yazımını düşürmez — province write'ı fırlatan sahte db ile TR satırlarının yine yazıldığı).
- [ ] **Step 2: FAIL → Step 3: Implement → Step 4: PASS** (`npm test` ingest'te).
- [ ] **Step 5: Branch'i main'e merge et, push et** — GitHub Actions pipeline'ı İZLE (`gh run watch`): test + deploy yeşil olmalı.
- [ ] **Step 6: Backfill:** `.dev.vars`'taki RUN_TOKEN ile prod tetikle ve doğrula:

```bash
RT=$(grep RUN_TOKEN /Users/suphero/Projects/suphero/tramerli/tramerli-ingest/.dev.vars | cut -d= -f2)
curl -s -X POST -H "Authorization: Bearer $RT" https://tramerli-ingest.<worker-domain>/__run | head -c 400
# worker URL'ini `npx wrangler deployments list` çıktısından ya da wrangler.jsonc'den doğrula
cd /Users/suphero/Projects/suphero/tramerli/tramerli
npx wrangler d1 execute tramerli --remote --command "SELECT COUNT(*) AS n, COUNT(DISTINCT province_code) AS iller, MIN(period) AS ilk, MAX(period) AS son FROM province_stats"
```

  Beklenti: iller=81, n ≈ 81 × dönem sayısı; sonuçları rapora yaz.
- [ ] **Step 7: Lokal D1'e de backfill** (Plan B geliştirmesi lokal veriyle test edilecek):
  lokal `__run` YERİNE hızlı yol — prod'dan çekmek yok; ingest'i lokal çalıştırmak yerine
  fixture'dan üret: `npx vitest` ortamı DEĞİL; şu pratik yol kullanılır: tramelri-ingest'te
  küçük bir script (`scripts/backfill-local.mjs`) fixture'ı parse edip
  `wrangler d1 execute tramerli --local` INSERT'leriyle doldurur; ya da daha basiti —
  frontend reposunda `npx wrangler d1 execute tramerli --local` ile prod'daki satırları
  kopyalamak İSTENMEZ (6-8k satır export/import zahmeti) — script yolu tercih edilir.
  Sonuç: lokal `SELECT COUNT(*)` ≈ prod ile aynı olmalı; rapora yaz.
