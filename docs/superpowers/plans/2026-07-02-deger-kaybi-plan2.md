# Yaş Bazlı Değer Kaybı — Plan 2: N-Yıl Piyasa Listeleri

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Piyasa'ya 4 "yaşa göre değer kaybı" listesi (araçlar/markalar × en düşük/en yüksek), sayfa içi [Oran|Tutar]+[1y-5y] switch'leri, 500/25 sayfalama, covering index'li backend sıralama ve og kartları.

**Architecture:** `lib/db.ts`'e dönem-kesiti self-join sorguları (model çiftleri; window fn ile model başına en yeni çift); marka seviyesi tüm çiftlerden JS medyanıyla (`lib/catalog-service.ts`); `/api/search`'e `n/m/l` paramları + 500 tavanı + sonlu-anahtar `cached()`; yeni `AgeFinderResults`/`AgeResultList` bileşenleri (mevcut FinderResults'a DOKUNULMAZ); `/bul` hub'ı 3 gruba ayrılır; og preset kartına `yas` ekseni. Migration `0004` covering index — ölçümle.

**Tech Stack:** Next.js 16, D1/SQLite (window fn), Vitest + RTL + better-sqlite3, mevcut Faz B og altyapısı.

**Spec:** `docs/superpowers/specs/2026-07-02-deger-kaybi-grafikleri-design.md` (Plan 2 bölümü + Performans + İlkeler).

## Global Constraints

- Branch: `deger-kaybi-plan2` (main'den).
- Metrik (spec): `kayıp_miktarı = fiyat(Y−N) − fiyat(Y)` (negatif = kayıp), `kayıp_oranı = kayıp_miktarı / fiyat(Y)`; her model için en YENİ geçerli çift; yalnız güncel dönem kesiti.
- Sort adları: `age_drop_min` (en az kaybeden; sıralama anahtarı DESC) / `age_drop_max` (ASC). Sıralama anahtarı seçili metriğe göre `dropRatio` ya da `dropAmount`.
- Marka: model çiftlerinin MEDYANI; **≥3 çift** şartı; satırda model sayısı; link `/hesapla/{maxToYear}/{markaSlug}`.
- `N ∈ {1..5}` (varsayılan 1), `m ∈ {oran,tutar}` (varsayılan oran); `l` preset'ten gelir. Geçersiz API paramı → 400; sayfada sessizce varsayılan.
- **Sayfalama:** 25'lik, "Daha fazla göster", **tavan 500** (`offset+limit>500` → boş). Age listeleri route'ta sayfa bazında `cached()` 6s (sonlu anahtar: sort+l+m+n+limit+offset).
- **Adlandırma/karışma:** "yaşa göre" dili; "yıllık"/"tazminat" YOK; age intro'larında reel'e, reel intro'larında age'e ayrım cümlesi; hub 3 grup: "Reel değer (son 12 ay, TÜFE düzeltmeli)" / "Yaşa göre değer kaybı (model yılı farkı)" / "Güncel değer"; rozet `yas`→"yaş".
- Kopyalar spec'te AYNEN pinli (4 preset title/h1/description/menuTitle/menuDesc/intro) — spec'ten kopyala.
- Mevcut `FinderResults`/`FinderResultList` ve reel/fiyat davranışı DEĞİŞMEZ (yalnız reel intro metinleri güncellenir).
- Her task: testler + `npm run lint && npm run typecheck` → commit (footer `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`). TDD: kırmızıyı GÖR.

---

### Task 1: Migration 0004 covering index + ZORUNLU ölçüm

**Files:**
- Create: `d1/migrations/0004_idx_ip_period_covering.sql`

**Interfaces:**
- Produces: `idx_ip_period_covering (period, brand_code, model_code, year, price)` — Task 2'nin self-join'inin e-tarafını index-only yapar; mevcut retention preset'i de hızlanır.

- [ ] **Step 1: Branch aç:** `git checkout -b deger-kaybi-plan2`

- [ ] **Step 2: Migration dosyası:**

```sql
-- Dönem-kesiti taramaları (yaş self-join'i + retention preset'i) için covering index:
-- e-tarafı (period dilimi) heap-lookup'sız index-only olur. Ölçüm: plan 2 Task 1 raporu.
CREATE INDEX idx_ip_period_covering
  ON insurance_prices (period, brand_code, model_code, year, price);
```

- [ ] **Step 3: ÖNCE ölçüm (index'siz, lokal tam replika ~614MB).** Age sorgusunun n=1 model-level halini (Task 2'deki SQL'in ORDER BY dropRatio DESC LIMIT 25 OFFSET 0, period=202606 sabitiyle — güncel period'u `SELECT MAX(period) FROM insurance_prices` ile bul) çalıştır ve süreyi + planı kaydet:

```bash
cd /Users/suphero/Projects/suphero/tramerli/tramerli
npx wrangler d1 execute tramerli --local --command "SELECT MAX(period) AS p FROM insurance_prices"
# EXPLAIN (index'siz):
npx wrangler d1 execute tramerli --local --command "EXPLAIN QUERY PLAN <Task2-SQL, ?'ler sabitlenmiş>"
time npx wrangler d1 execute tramerli --local --command "<Task2-SQL sabitlenmiş>" > /dev/null
```

- [ ] **Step 4: Uygula (lokal + prod) ve SONRA ölçümü tekrarla:**

```bash
npx wrangler d1 migrations apply tramerli --local
npx wrangler d1 migrations apply tramerli --remote   # additive; retention'a da yarar
# EXPLAIN + time tekrarı → raporda önce/sonra karşılaştır (USING COVERING INDEX beklenir)
```

Kazanç yoksa (süre/plan değişmiyorsa) DURMA ama raporda açıkça yaz — final review karar verir (spec: kör index bırakılmaz).

- [ ] **Step 5: Commit:**

```bash
git add d1/migrations/0004_idx_ip_period_covering.sql
git commit -m "perf(d1): dönem-kesiti covering index — yaş self-join + retention (ölçüm raporda)"
```

---

### Task 2: `lib/db.ts` yaş sorguları + `median` yardımcıcı (TDD)

**Files:**
- Modify: `lib/db.ts` (tipler + iki sorgu), `lib/depreciation.ts` (`median` export), `lib/depreciation.test.ts`, `lib/db-stats.test.ts` (seed genişletme + describe)

**Interfaces (sonraki task'ler buna bağlanır):**
- `lib/depreciation.ts`: `export function median(values: number[]): number` (boş dizi → NaN döndürme — çağıran boş vermez; sıralı kopya üzerinden orta/çift-ortalama).
- `lib/db.ts`:

```ts
export type AgeModelRow = {
  brand: Brand; model: Model;
  toYear: number; fromYear: number;
  price: number;                 // fiyat(Y)
  dropAmount: number;            // fiyat(Y−N) − fiyat(Y)  (negatif = kayıp)
  dropRatio: number;             // dropAmount / fiyat(Y)
};
export type AgeSort = "age_drop_min" | "age_drop_max";
export type AgeMetric = "oran" | "tutar";
export async function searchAgeModels(
  db: D1Database,
  f: { n: number; sort: AgeSort; metric: AgeMetric; limit: number; offset: number }
): Promise<AgeModelRow[]>;
export async function allAgePairs(db: D1Database, n: number): Promise<AgeModelRow[]>; // limitsiz; marka agg için
```

- SQL çekirdeği (iki fonksiyon paylaşır; `?n` = yıl farkı, `?p` = latestPricePeriod):

```sql
WITH pairs AS (
  SELECT e.brand_code, e.model_code, e.year AS toYear, (e.year - ?n) AS fromYear,
         e.price AS price, (p.price - e.price) AS dropAmount,
         (p.price - e.price) * 1.0 / e.price AS dropRatio,
         ROW_NUMBER() OVER (PARTITION BY e.brand_code, e.model_code ORDER BY e.year DESC) AS rn
  FROM insurance_prices e
  JOIN insurance_prices p
    ON p.brand_code = e.brand_code AND p.model_code = e.model_code
   AND p.year = e.year - ?n AND p.period = e.period
  WHERE e.period = ?p AND e.price > 0
)
SELECT b.code AS bcode, b.name AS bname, m.code AS mcode, m.name AS mname,
       toYear, fromYear, price, dropAmount, dropRatio
FROM pairs
JOIN brands b ON b.code = pairs.brand_code
JOIN models m ON m.brand_code = pairs.brand_code AND m.code = pairs.model_code
WHERE rn = 1
```

`searchAgeModels` buna `ORDER BY {dropRatio|dropAmount} {DESC|ASC}, b.name, m.name LIMIT ? OFFSET ?` ekler (yön: `age_drop_min`→DESC, `age_drop_max`→ASC — İŞARETLİ değerde "en az kaybeden" en büyük değerdir); `allAgePairs` ORDER/LIMIT'siz döner. Metrik/yön SQL'e yalnız whitelist'ten string eklenir (kullanıcı girdisi değil — enum).

- [ ] **Step 1: Kırmızı testler.** `lib/depreciation.test.ts`'e:

```ts
import { median } from "@/lib/depreciation";
describe("median", () => {
  it("odd/even", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
```

`lib/db-stats.test.ts` seed'ine EK satırlar (mevcutları koru; 202605 kesiti):

```sql
INSERT INTO brands (code, name) VALUES (7, 'ZETA');
INSERT INTO models (brand_code, code, name) VALUES (7, 700, 'Z1'), (3, 150, 'K1');
INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES
  (7, 700, 2025, 202605, '2026-05-01', '2026-06-01', 400000),
  (7, 700, 2026, 202605, '2026-05-01', '2026-06-01', 500000),   -- Z1: 1y drop −100k / −%20
  (3, 150, 2023, 202605, '2026-05-01', '2026-06-01', 900000),
  (3, 150, 2024, 202605, '2026-05-01', '2026-06-01', 950000);   -- K1: en yeni çift 2024 (2023→2024), −50k/−%5,26...
```

(Mevcut seed'de 143'ün 2024/2025/2026 fiyatları var → 143'ün en yeni çifti 2026: −200k/−%20.)
Yeni describe:

```ts
describe("yaş çift sorguları", () => {
  it("searchAgeModels: model başına EN YENİ çift, oran sıralı (min→DESC)", async () => {
    const rows = await db.searchAgeModels(D1 as never, { n: 1, sort: "age_drop_min", metric: "oran", limit: 10, offset: 0 });
    // K1 −%5,26 en az kayıp → ilk; 143 ve Z1 −%20 (isim sırası: GIULIA? seed'de 143 'Focus') → ada göre
    expect(rows[0].model.code).toBe(150);
    expect(rows[0].toYear).toBe(2024);
    expect(rows[0].dropAmount).toBe(-50000);
    const codes = rows.map((r) => r.model.code);
    expect(codes).toContain(143);
    expect(codes).toContain(700);
    // 143 için en yeni çift 2026 olmalı (2025 çifti elenir):
    const r143 = rows.find((r) => r.model.code === 143)!;
    expect(r143.toYear).toBe(2026);
    expect(r143.dropAmount).toBe(-200000);
  });
  it("age_drop_max ters sıralar; tutar metriği miktara göre sıralar", async () => {
    const byAmount = await db.searchAgeModels(D1 as never, { n: 1, sort: "age_drop_max", metric: "tutar", limit: 10, offset: 0 });
    expect(byAmount[0].dropAmount).toBe(-200000); // en büyük mutlak kayıp
  });
  it("n=2 çifti ve eşleşmeyen modeller doğal elenir", async () => {
    const rows = await db.searchAgeModels(D1 as never, { n: 2, sort: "age_drop_min", metric: "oran", limit: 10, offset: 0 });
    // yalnız 143 (2024→2026: −400k/−%40); Z1 ve K1'de 2 yıl arayla çift yok
    expect(rows.map((r) => r.model.code)).toEqual([143]);
    expect(rows[0].dropAmount).toBe(-400000);
  });
  it("allAgePairs limitsiz aynı satırları döner", async () => {
    const all = await db.allAgePairs(D1 as never, 1);
    expect(all.length).toBe(3);
  });
});
```

- [ ] **Step 2: Kırıldıklarını gör** → FAIL. **Step 3: Implement** (Interfaces'teki SQL + tip eşlemesi; `latestPricePeriod` çağrısı, null → []). **Step 4: PASS. Step 5: Kapı + commit** `feat(yas): model çifti sorguları — en yeni çift + metrik sıralama`.

---

### Task 3: Servis (slug + marka medyanı) + `/api/search` + client (TDD)

**Files:**
- Modify: `lib/catalog-service.ts`, `lib/catalog-service.test.ts`, `app/api/search/route.ts`, `app/api/search/route.test.ts`, `lib/api.ts`

**Interfaces:**
- `lib/catalog-service.ts`:

```ts
export type AgeModelRowOut = {
  to_year: number; from_year: number;
  brand: SlugItem; model: SlugItem;
  price: number; drop_amount: number; drop_ratio: number;
};
export type AgeBrandRowOut = {
  brand: SlugItem; model_count: number; max_to_year: number;
  drop_amount: number; drop_ratio: number;   // medyanlar
};
export async function searchAgeModelsSlugged(d, f: { n; sort; metric; limit; offset }): Promise<AgeModelRowOut[]>
export async function searchAgeBrandsSlugged(d, f: { n; sort; metric; limit; offset }): Promise<AgeBrandRowOut[]>
```

  - Model: `searchAgeModels` → slug çözümü `searchSlugged`'daki paralel prefetch deseniyle (tekil `toYear` + `(toYear, brand)` çiftleri; çözülemeyen satır düşer). Link yılı `to_year`.
  - Marka: `allAgePairs(n)` → brand başına grupla; **çift sayısı ≥3** filtresi; `drop_ratio = median(ratios)`, `drop_amount = median(amounts)` (`median` @ lib/depreciation); `max_to_year = max(toYear)`; metrik+yön sıralaması JS'te; offset/limit dilimi; marka slug'ları `listBrands(maxToYear)` map'lerinden paralel çözülür (çözülemeyen düşer).
- `/api/search/route.ts`: sort age ise → `n` (yoksa 1; geçersiz → 400), `m` (yoksa "oran"; geçersiz → 400), `l` (yoksa "model"; geçersiz → 400), `offset+limit > 500` → `NextResponse.json([])`; sonuç `cached()` ile (import `cached` @ lib/cache): anahtar `age-${sort}-${l}-${m}-${n}-${limit}-${offset}`, TTL 21600. l==="model" → searchAgeModelsSlugged, değilse searchAgeBrandsSlugged. Age-dışı sort'larda `n/m/l` yok sayılır (mevcut akış birebir).
- `lib/api.ts` (client):

```ts
export type AgeModelRow = { to_year: number; from_year: number; brand: CatalogSlugItem; model: CatalogSlugItem; price: number; drop_amount: number; drop_ratio: number };
export type AgeBrandRow = { brand: CatalogSlugItem; model_count: number; max_to_year: number; drop_amount: number; drop_ratio: number };
export function searchAge(params: Record<string, string | number>): Promise<AgeModelRow[] | AgeBrandRow[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
  return getJSON(`/search?${qs.toString()}`);
}
```

- [ ] **Step 1: Kırmızı testler.**
  `lib/catalog-service.test.ts` (mevcut seed'i Task 2'deki EK satırlarla genişlet — iki test dosyası benzer seed kullanıyor; buradaki kendi seed'ine aynı ekleri yap):

```ts
it("searchAgeModelsSlugged: slug'lu satırlar, link yılı to_year", async () => {
  const rows = await svc.searchAgeModelsSlugged(D1 as never, { n: 1, sort: "age_drop_min", metric: "oran", limit: 10, offset: 0 });
  const r = rows.find((x) => x.model.code === 143)!;
  expect(r.brand.slug).toBe("ford");
  expect(r.to_year).toBe(2026);
  expect(r.drop_amount).toBe(-200000);
});
it("searchAgeBrandsSlugged: <3 çiftli markalar elenir", async () => {
  const rows = await svc.searchAgeBrandsSlugged(D1 as never, { n: 1, sort: "age_drop_max", metric: "oran", limit: 10, offset: 0 });
  expect(rows).toEqual([]); // seed'de hiçbir markada ≥3 çift yok
});
```

  (≥3'lü pozitif senaryo için seed'e Ford'a üçüncü çift ekle: `(3, 151, ...)` modeliyle 2025+2026 fiyatı — o zaman Ford 3 çift olur; medyan assert'i: ratios [−0.2, −%5.26'lık K1 çifti... DİKKAT K1'in en yeni çifti 2024 → yine sayılır] → üç oranın medyanı beklenen değerle pinlenir. Testte kesin sayıları seed'inden HESAPLAYARAK yaz.)
  `app/api/search/route.test.ts`'e (mevcut mock düzenine `searchAgeModelsSlugged/searchAgeBrandsSlugged` eklenir):

```ts
it("age sort: n/m/l defaults + service seçimi", async () => {
  const res = await get("?sort=age_drop_min");
  expect(res.status).toBe(200);
  expect(searchAgeModelsSlugged).toHaveBeenCalledWith(expect.anything(),
    expect.objectContaining({ n: 1, metric: "oran", sort: "age_drop_min", limit: 25, offset: 0 }));
});
it("age sort: l=marka brand servisine gider; geçersiz n → 400", async () => {
  await get("?sort=age_drop_max&l=marka&n=3&m=tutar");
  expect(searchAgeBrandsSlugged).toHaveBeenCalledWith(expect.anything(),
    expect.objectContaining({ n: 3, metric: "tutar" }));
  expect((await get("?sort=age_drop_min&n=9")).status).toBe(400);
  expect((await get("?sort=age_drop_min&m=x")).status).toBe(400);
});
it("500 tavanı: offset+limit>500 boş dizi", async () => {
  const res = await get("?sort=age_drop_min&offset=500&limit=25");
  expect(await res.json()).toEqual([]);
  expect(searchAgeModelsSlugged).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Kırıldıklarını gör → Step 3: Implement → Step 4: PASS.**
- [ ] **Step 5: Kapı + commit** `feat(yas): slug'lu model/marka age servisleri + /api/search n-m-l + 500 tavanı`.

---

### Task 4: Preset'ler + `AgeResultList` + `AgeFinderResults` (TDD)

**Files:**
- Modify: `lib/presets.ts`, `lib/presets.test.ts`
- Create: `components/AgeResultList.tsx`, `components/AgeResultList.test.tsx`, `components/AgeFinderResults.tsx`, `components/AgeFinderResults.test.tsx`

**Interfaces:**
- `lib/presets.ts`: `FinderAxis = "reel" | "fiyat" | "yas"`; `FinderSort`'a `"age_drop_min" | "age_drop_max"`; `FinderPreset`'e `level?: "model" | "marka"`; 4 yeni preset — **kopyalar spec'ten AYNEN** (`yasa-gore-deger-kaybi-en-dusuk-araclar`, `-en-yuksek-araclar`, `-en-dusuk-markalar`, `-en-yuksek-markalar`); mevcut 2 reel preset intro'suna spec'teki ayrım cümlesi EKLENİR (sonuna).
- `AgeResultList({ rows, level }: { rows: AgeModelRow[] | AgeBrandRow[]; level: "model" | "marka" })` — model satırı: link `/hesapla/{to_year}/{brand.slug}/{model.slug}`, sol `"{to_year} {brand.name} {model.name}"`, sağ üst `"{from_year} → {to_year}"`, sağ alt `−%X · −₺Y` (negatif kırmızı, pozitif yeşil `#1F7A54`; formatSignedPercent + formatCurrency, sıra: oran · tutar); marka satırı: link `/hesapla/{max_to_year}/{brand.slug}`, sol `brand.name` + `{model_count} model` rozeti, sağ aynı (medyan). Boş rows → mevcut FinderResultList'teki boş-durum paragrafının aynısı.
- `AgeFinderResults({ preset, initialRows, initialN, initialMetric }: { preset: FinderPreset; initialRows: ...; initialN: number; initialMetric: "oran" | "tutar" })` — iki segmented grup ([Oran|Tutar], [1y..5y], ChartSwitcher buton stili, aria-pressed); değişimde `searchAge({ sort: preset.sort, l: preset.level, n, m, limit: 25, offset: 0 })` ile listeyi sıfırdan çeker, `replaceState` ile `?n=&m=` yazar (varsayılan kombinasyonda param temizlenir: `/bul/{slug}`); "Daha fazla göster" mevcut FinderResults deseni (offset=rows.length, n/m taşınır), `rows.length >= 500` ya da kısa sayfa → done.

- [ ] **Step 1: Kırmızı testler.** `lib/presets.test.ts`'e: 8 preset; 4 yenisinin slug/sort/level'ı; reel intro'ların "Yaşa göre değer kaybı listelerine bakın" içerdiği. `AgeResultList.test.tsx`: model satır link/format asserti (drop_amount −200000 → `−₺200.000`, drop_ratio −0.2 → `−%20`); marka satırında `3 model` rozeti + marka linki. `AgeFinderResults.test.tsx`: switch'ler render; N tıklaması `searchAge`'i `n: 3` ile çağırır ve listeyi değiştirir (lib/api mock); URL `?n=3` olur; 25'ten kısa yanıt "Daha fazla göster"i gizler.
- [ ] **Step 2: FAIL gör → Step 3: Implement → Step 4: PASS → Step 5: commit** `feat(yas): 4 age preset + AgeResultList/AgeFinderResults (switch + 500/25 sayfalama)`.

---

### Task 5: `/bul/[slug]` yas dalı + hub gruplaması + og `yas` ekseni (TDD)

**Files:**
- Modify: `app/bul/[slug]/page.tsx`, `app/bul/[slug]/page.test.tsx`, `app/bul/page.tsx`, `app/bul/page.hub.test.tsx`, `lib/og/preset-card.tsx`, `lib/og/preset-card.test.tsx`, `app/api/og/route.tsx`, `app/api/og/route.test.tsx`

**Interfaces:**
- `/bul/[slug]`: preset.axis === "yas" ise → `searchParams`'tan `n` (1-5 dışı → 1) ve `m` ("oran"/"tutar" dışı → "oran"); ilk sayfa server'da `searchAgeModelsSlugged`/`searchAgeBrandsSlugged` (level'a göre; catalog'a ince `cache()` sarmalayıcılar: `getAgeRows(preset, n, m, limit, offset)` — route cache'iyle aynı anahtar şemasında `cached()`); başlık altına not: `"{n} yıl farkı · güncel dönem kesiti"`; liste `AgeFinderResults`; ItemList JSON-LD model level'da leaf URL'leriyle, marka level'da marka hub URL'leriyle. Diğer eksenler birebir mevcut akış.
- Hub 3 grup: `FINDER_PRESETS` axis'e göre bölünür; grup başlıkları + tek satır açıklama (spec); rozet map `{reel:"reel", fiyat:"fiyat", yas:"yaş"}` (rozet stili yas için `bg-secondary text-primary`).
- `lib/og/preset-card.tsx`: `PresetCardProps.axis`'e `"yas"`; yas'ta sağ sütun `formatSignedPercent(r.realChange)` ("reel" öneki YOK; negatif `#F87171` / pozitif `#34D399`).
- `app/api/og/route.tsx` preset dalı: `preset.axis === "yas"` → level'a göre servis (n=1, metric "oran", limit 10, offset 0); satır map: model → `label: "{to_year} {brand.name} {model.name}"`, marka → `label: "{brand.name} ({model_count} model)"`; `realChange: drop_ratio`, `price: 0` (yas'ta kullanılmaz); damga: `Kaynak: TSB Kasko Değer Listesi · {formatPeriod(await latestPricePeriod(getDb()))} · 1 yıl farkı`.

- [ ] **Step 1: Kırmızı testler:** `/bul/[slug]` testine yas preset render'ı (mock servisler; switch butonları + not satırı + ItemList JSON-LD leaf URL'i), geçersiz `?n=9` → varsayılan 1 ile servis çağrısı. Hub testine: üç grup başlığı; "yaş" rozetli 4 kart. preset-card testine: yas ekseninde `−%20` render + "reel" öneki YOK. og route testine: `?preset=yasa-gore-deger-kaybi-en-dusuk-araclar` → 200 + model servisinin `{n:1, metric:"oran", limit:10}` ile çağrıldığı; markalar preset'i → brand servisi.
- [ ] **Step 2: FAIL → Step 3: Implement → Step 4: PASS (mevcut tüm testler dahil) → Step 5: commit** `feat(yas): /bul yas sayfaları + gruplanmış Piyasa menüsü + og yas kartı`.

---

### Task 6: Doğrulama + ROADMAP

- [ ] **Step 1: Dev doğrulama** (kullanıcının :3000 dev sunucusu ÇALIŞIYORSA onu kullan — Next 16 tek-dev-lock; ASLA öldürme. Kapalıysa PORT=3101 kendi sunucunu aç/kapat):

```bash
BASE=http://localhost:3000   # ya da 3101
curl -s "$BASE/bul" | grep -c "Yaşa göre değer kaybı"                       # >=1 (grup başlığı)
curl -s "$BASE/bul/yasa-gore-deger-kaybi-en-dusuk-araclar?n=3&m=tutar" -o /dev/null -w "%{http_code}\n"  # 200
curl -s "$BASE/api/og?preset=yasa-gore-deger-kaybi-en-yuksek-markalar" -o /tmp/og-yas.png -w "%{http_code} %{size_download}B\n"  # 200 png
# Headless screenshot: age listesi (switch'ler + satır formatı) — AÇ ve BAK; .superpowers/sdd/ altına kopyala.
```

- [ ] **Step 2: API tavan/param canlı kontrol:** `?sort=age_drop_min&offset=500` → `[]`; `?n=9` → 400.
- [ ] **Step 3: ROADMAP** — "✅ Son tamamlananlar"a tek bullet: yaş bazlı değer kaybı (grafikler + 4 Piyasa listesi + covering index).
- [ ] **Step 4: `npm run check` + commit** `docs(roadmap): yaş bazlı değer kaybı tamam`.
