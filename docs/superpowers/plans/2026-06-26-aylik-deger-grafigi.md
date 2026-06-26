# Aylık Değer-Zaman Grafiği (Faz 2-B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aracın aylık TSB değer seyrini (tramersiz) ve girilen tramerlerin oluştukları aylardan itibaren basamaklı etkisini (tramerli) gösteren interaktif bir değer-zaman grafiği; backend formülün tek kaynağı, frontend yalnız çizer.

**Architecture:** B-hibrit. Backend: cache'lenebilir `GET …/prices` (aylık tramersiz seri) + `/calculate`'e `monthly` (aylık tramerli seri) + saf `domain.CalculateSeries`. Frontend: Recharts tabanlı `ValueChart` (+ SSR/SEO veri tablosu), `VehicleCalculator`/programatik/interaktif entegrasyon, freshness + benzersiz paragraf.

**Tech Stack:** Go 1.22+ (net/http ServeMux, pgx, testcontainers), Next.js 16 / React 19, Recharts, Tailwind v4/shadcn, Vitest.

## Global Constraints

- Spec: `tramerli-frontend/docs/superpowers/specs/2026-06-26-aylik-deger-grafigi-design.md`. Güncel `main` üstüne kurulur (kurumsal + rehber merged).
- **İKİ REPO.** Her task hangi repoda olduğunu belirtir: **[BE]** = `/Users/suphero/Projects/suphero/tramerli/tramerli-backend`, **[FE]** = `/Users/suphero/Projects/suphero/tramerli/tramerli-frontend`. Her repoda kendi feature branch'i.
- **Formül tek kaynak = backend.** Frontend değerleme matematiği içermez; yalnız `tramersiz`/`tramerli` dizilerini çizer.
- `CalculateSeries` tramerli formülü `Calculate` ile **birebir** olmalı: `tramerli(ay) = price − round(price × clamp(cumRatio,0..1))`, `<0 → 0`. cumRatio(ay) = Σ `(t.Amount/t.PriceAtDate)` for tramers with `t.Date < ay.ValidTo` ve `t.PriceAtDate>0`. **Invariant:** son ayın `tramerli`'si == `Calculate(current_price, tramers).ValueWithTramer`.
- ISO tarih ("YYYY-MM-DD") string karşılaştırması = kronolojik (lexicographic) — koru.
- `recharts` (React 19 uyumlu sürüm) eklenir; gerekirse `npm install recharts` peer-dep için `--legacy-peer-deps`.
- SEO çıpası = **SSR veri tablosu** (grafik client'ta hydrate olur). Tek H1/sayfa; serif yok.
- Commit mesajları sonuna: `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.
- [BE] her task sonunda `go test ./...` yeşil; [FE] `npm run test` yeşil.

---

### Task 1 [BE]: `domain.CalculateSeries` + tipler (saf, TDD)

**Files:**
- Modify: `internal/domain/calc.go`
- Test: `internal/domain/calc_series_test.go` (Create)

**Interfaces:**
- Produces: `domain.MonthPrice{Period string; Price int64; ValidTo string}`, `domain.DatedTramer{Date string; PriceAtDate int64; Amount int64}`, `domain.MonthValue{Period string; Tramersiz int64; Tramerli int64}` (json: period/tramersiz/tramerli), `func CalculateSeries(history []MonthPrice, tramers []DatedTramer) []MonthValue`.

- [ ] **Step 1: Başarısız testi yaz — `internal/domain/calc_series_test.go`**

```go
package domain

import "testing"

func TestCalculateSeries_SingleTramerStepsLaterMonths(t *testing.T) {
	hist := []MonthPrice{
		{Period: "2024-01-01", Price: 1000000, ValidTo: "2024-02-01"},
		{Period: "2024-02-01", Price: 900000, ValidTo: "2024-03-01"},
		{Period: "2024-03-01", Price: 800000, ValidTo: "2024-04-01"},
	}
	// Tramer in Feb: ratio = 90000/900000 = 0.10 (price at its date).
	got := CalculateSeries(hist, []DatedTramer{{Date: "2024-02-10", PriceAtDate: 900000, Amount: 90000}})
	// Jan: no tramer yet → tramerli == tramersiz.
	if got[0].Tramerli != 1000000 {
		t.Fatalf("jan tramerli: want 1000000, got %d", got[0].Tramerli)
	}
	// Feb onward: 10% off that month's price.
	if got[1].Tramerli != 900000-90000 {
		t.Fatalf("feb tramerli: want 810000, got %d", got[1].Tramerli)
	}
	if got[2].Tramerli != 800000-80000 {
		t.Fatalf("mar tramerli: want 720000, got %d", got[2].Tramerli)
	}
}

func TestCalculateSeries_MultipleSameAndDifferentMonths(t *testing.T) {
	hist := []MonthPrice{
		{Period: "2024-01-01", Price: 1000000, ValidTo: "2024-02-01"},
		{Period: "2024-02-01", Price: 1000000, ValidTo: "2024-03-01"},
	}
	tramers := []DatedTramer{
		{Date: "2024-01-05", PriceAtDate: 1000000, Amount: 100000}, // 10% in Jan
		{Date: "2024-01-20", PriceAtDate: 1000000, Amount: 50000},  // +5% same month
		{Date: "2024-02-10", PriceAtDate: 1000000, Amount: 50000},  // +5% in Feb
	}
	got := CalculateSeries(hist, tramers)
	// Jan: 15% off.
	if got[0].Tramerli != 850000 {
		t.Fatalf("jan: want 850000, got %d", got[0].Tramerli)
	}
	// Feb: 20% off.
	if got[1].Tramerli != 800000 {
		t.Fatalf("feb: want 800000, got %d", got[1].Tramerli)
	}
}

func TestCalculateSeries_ClampsAndSkipsZeroPrice(t *testing.T) {
	hist := []MonthPrice{{Period: "2024-02-01", Price: 1000000, ValidTo: "2024-03-01"}}
	got := CalculateSeries(hist, []DatedTramer{
		{Date: "2024-01-01", PriceAtDate: 0, Amount: 50000},        // skipped (price<=0)
		{Date: "2024-01-02", PriceAtDate: 1000000, Amount: 1500000}, // 150% → clamp
	})
	if got[0].Tramerli != 0 {
		t.Fatalf("clamp: want 0, got %d", got[0].Tramerli)
	}
}

func TestCalculateSeries_LastMonthMatchesCalculate(t *testing.T) {
	// The series' last month must equal the single-number Calculate result —
	// this is what makes FE/BE drift impossible.
	hist := []MonthPrice{
		{Period: "2024-01-01", Price: 2100000, ValidTo: "2024-02-01"},
		{Period: "2024-02-01", Price: 2000000, ValidTo: "2024-03-01"},
	}
	tramers := []DatedTramer{
		{Date: "2024-01-15", PriceAtDate: 1000000, Amount: 100000},
		{Date: "2024-01-16", PriceAtDate: 1000000, Amount: 50000},
	}
	series := CalculateSeries(hist, tramers)
	calc := Calculate(2000000, []Tramer{
		{PriceAtDate: 1000000, Amount: 100000},
		{PriceAtDate: 1000000, Amount: 50000},
	})
	if series[len(series)-1].Tramerli != calc.ValueWithTramer {
		t.Fatalf("invariant broken: series last %d != Calculate %d",
			series[len(series)-1].Tramerli, calc.ValueWithTramer)
	}
}
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run (cwd `tramerli-backend`): `go test ./internal/domain/ -run CalculateSeries`
Expected: FAIL — `undefined: CalculateSeries` (ve tipler).

- [ ] **Step 3: `internal/domain/calc.go`'ya ekle (mevcut `Calculate` aynen korunur)**

Dosyanın sonuna ekle:

```go
// MonthPrice is one month's published price plus the end of its validity window.
type MonthPrice struct {
	Period  string // valid_from, YYYY-MM-DD
	Price   int64
	ValidTo string // YYYY-MM-DD, half-open upper bound
}

// DatedTramer is one accident record with its date and the insurance price valid at that date.
type DatedTramer struct {
	Date        string // YYYY-MM-DD
	PriceAtDate int64
	Amount      int64
}

// MonthValue is one month of the value timeline.
type MonthValue struct {
	Period    string `json:"period"`
	Tramersiz int64  `json:"tramersiz"`
	Tramerli  int64  `json:"tramerli"`
}

// CalculateSeries builds the monthly tramersiz/tramerli timeline. For each month,
// the cumulative ratio of all tramers that occurred before that month's window end
// is applied to that month's price using the SAME rounding as Calculate, so the
// final month equals Calculate(currentPrice, ...).ValueWithTramer exactly.
func CalculateSeries(history []MonthPrice, tramers []DatedTramer) []MonthValue {
	out := make([]MonthValue, 0, len(history))
	for _, m := range history {
		var ratio float64
		for _, tr := range tramers {
			if tr.PriceAtDate <= 0 {
				continue
			}
			// ISO date string compare == chronological. A tramer affects this month
			// (and all later months) once it has occurred before the month's window end.
			if tr.Date < m.ValidTo {
				ratio += float64(tr.Amount) / float64(tr.PriceAtDate)
			}
		}
		if ratio > 1 {
			ratio = 1
		}
		tramerli := m.Price - int64(math.Round(float64(m.Price)*ratio))
		if tramerli < 0 {
			tramerli = 0
		}
		out = append(out, MonthValue{Period: m.Period, Tramersiz: m.Price, Tramerli: tramerli})
	}
	return out
}
```

(`math` zaten import edilmiş.)

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `go test ./internal/domain/`
Expected: PASS (tüm domain testleri).

- [ ] **Step 5: Commit**

```bash
git add internal/domain/calc.go internal/domain/calc_series_test.go
git commit -m "feat(be): aylık değer serisi (domain.CalculateSeries) + Calculate ile invariant"
```

---

### Task 2 [BE]: `db.Store.PriceHistory` + Querier + fakeStore + entegrasyon testi

**Files:**
- Modify: `internal/db/store.go`
- Modify: `internal/api/handlers.go` (Querier interface'e metot)
- Modify: `internal/api/handlers_test.go` (fakeStore'a metot)
- Test: `internal/db/store_test.go` (PriceHistory testi ekle)

**Interfaces:**
- Produces: `db.MonthPrice{Period, Price, ValidFrom, ValidTo string/int64}`, `func (s *Store) PriceHistory(ctx, brand, model, year int) ([]MonthPrice, error)`. Querier'a `PriceHistory(...)` eklenir.

- [ ] **Step 1: `internal/db/store.go`'ya `MonthPrice` + `PriceHistory` ekle**

```go
// MonthPrice is one published monthly price with its validity window (YYYY-MM-DD).
type MonthPrice struct {
	Period    string `json:"period"`
	Price     int64  `json:"price"`
	ValidFrom string `json:"valid_from"`
	ValidTo   string `json:"valid_to"`
}

// PriceHistory returns every published monthly price for this model-year, ascending by period.
func (s *Store) PriceHistory(ctx context.Context, brand, model, year int) ([]MonthPrice, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT price, valid_from, valid_to FROM insurance_prices
		 WHERE brand_code = $1 AND model_code = $2 AND year = $3 ORDER BY period ASC`,
		brand, model, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []MonthPrice
	for rows.Next() {
		var price int64
		var from, to time.Time
		if err := rows.Scan(&price, &from, &to); err != nil {
			return nil, err
		}
		f := from.Format("2006-01-02")
		out = append(out, MonthPrice{Period: f, Price: price, ValidFrom: f, ValidTo: to.Format("2006-01-02")})
	}
	return out, rows.Err()
}
```

- [ ] **Step 2: `internal/api/handlers.go` — Querier arayüzüne ekle**

`Querier` interface'inin içine (örn. `ModelYears` satırının altına) ekle:

```go
	PriceHistory(ctx context.Context, brand, model, year int) ([]db.MonthPrice, error)
```

- [ ] **Step 3: `internal/api/handlers_test.go` — fakeStore'a ekle (derleme için)**

`fakeStore` metotlarının yanına ekle (2 aylık örnek seri; `ghostBrandStore` fakeStore'u embed ettiği için otomatik miras alır):

```go
func (fakeStore) PriceHistory(context.Context, int, int, int) ([]db.MonthPrice, error) {
	return []db.MonthPrice{
		{Period: "2024-01-01", Price: 2100000, ValidFrom: "2024-01-01", ValidTo: "2024-02-01"},
		{Period: "2024-02-01", Price: 2000000, ValidFrom: "2024-02-01", ValidTo: "2024-03-01"},
	}, nil
}
```

- [ ] **Step 4: `internal/db/store_test.go` — PriceHistory entegrasyon testi ekle (testcontainers)**

Mevcut seed verisini kullanan testlerin yanına, aynı `newTestStore`/seed desenini izleyen bir test ekle. (Mevcut dosyadaki seed fonksiyonunu ve örnek (brand,model,year) değerlerini kullan; aşağıdaki iskeleti oradaki seed'e göre uyarlayıp gerçek kodlarla doldur:)

```go
func TestPriceHistory_AscendingByPeriod(t *testing.T) {
	s := newTestStore(t)
	seed(t, s) // mevcut testlerdeki seed helper'ı
	ctx := context.Background()
	// seed'deki gerçek (brand, model, year) ile çağır:
	got, err := s.PriceHistory(ctx, /*brand*/ 3, /*model*/ 143, /*year*/ 2020)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) < 1 {
		t.Fatalf("expected price history rows, got %d", len(got))
	}
	for i := 1; i < len(got); i++ {
		if got[i-1].Period > got[i].Period {
			t.Fatalf("not ascending: %s then %s", got[i-1].Period, got[i].Period)
		}
	}
}
```

(Not: `seed` helper'ı ve örnek kodlar mevcut `store_test.go`'da hangi adla/değerle ise onu kullan; uydurma değil mevcut seed'e bağla. Eğer seed insurance_prices satırı içermiyorsa, mevcut `CurrentPrice`/`PriceAt` testlerinin kullandığı insurance_prices seed'ini referans al.)

- [ ] **Step 5: Testleri doğrula**

Run: `go test ./...`
Expected: PASS (derleme + domain + api fakeStore + store testcontainers; Docker gerekir).

- [ ] **Step 6: Commit**

```bash
git add internal/db/store.go internal/api/handlers.go internal/api/handlers_test.go internal/db/store_test.go
git commit -m "feat(be): Store.PriceHistory (aylık fiyat geçmişi) + Querier + fakeStore + test"
```

---

### Task 3 [BE]: `GET …/prices` endpoint + route + `/calculate` `monthly` genişletme

**Files:**
- Modify: `internal/api/catalog.go` (yeni `catalogPrices`)
- Modify: `internal/api/handlers.go` (route + `/calculate` `monthly`)
- Modify: `internal/api/handlers_test.go` (yeni testler)

**Interfaces:**
- Consumes: `db.MonthPrice`/`Store.PriceHistory` (Task 2), `domain.CalculateSeries`/`MonthValue`/`MonthPrice`/`DatedTramer` (Task 1).
- Produces: `GET /catalog/{year}/{brand}/{model}/prices` → `[]db.MonthPrice` JSON; `calcResponse.Monthly []domain.MonthValue` (json `monthly`).

- [ ] **Step 1: Başarısız testleri yaz — `internal/api/handlers_test.go`'ya ekle**

```go
func TestCatalogPrices(t *testing.T) {
	r := NewRouter(fakeStore{})
	req := httptest.NewRequest(http.MethodGet, "/catalog/2020/alfa/147/prices", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("status %d body %s", w.Code, w.Body.String())
	}
	body := w.Body.String()
	if !strings.Contains(body, `"price":2000000`) || !strings.Contains(body, `"period":"2024-02-01"`) {
		t.Fatalf("body: %s", body)
	}
}

func TestCalculateReturnsMonthly(t *testing.T) {
	r := NewRouter(fakeStore{})
	body := `{"brand_code":3,"model_code":143,"year":2020,"tramers":[{"date":"2024-01-15","amount":210000}]}`
	req := httptest.NewRequest(http.MethodPost, "/calculate", strings.NewReader(body))
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("status %d body %s", w.Code, w.Body.String())
	}
	var resp struct {
		ValueWithTramer int64 `json:"value_with_tramer"`
		Monthly         []struct {
			Period    string `json:"period"`
			Tramersiz int64  `json:"tramersiz"`
			Tramerli  int64  `json:"tramerli"`
		} `json:"monthly"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if len(resp.Monthly) != 2 {
		t.Fatalf("monthly len: want 2, got %d", len(resp.Monthly))
	}
	// Invariant: last month tramerli == value_with_tramer.
	if resp.Monthly[len(resp.Monthly)-1].Tramerli != resp.ValueWithTramer {
		t.Fatalf("last monthly tramerli %d != value_with_tramer %d",
			resp.Monthly[len(resp.Monthly)-1].Tramerli, resp.ValueWithTramer)
	}
}
```

- [ ] **Step 2: Testlerin başarısız olduğunu doğrula**

Run: `go test ./internal/api/ -run 'CatalogPrices|CalculateReturnsMonthly'`
Expected: FAIL (route yok / `monthly` yok).

- [ ] **Step 3: `internal/api/catalog.go` — `catalogPrices` handler ekle**

`catalogVehicle`'ın altına ekle (aynı slug-çözüm desenini kullanır):

```go
// GET /catalog/{year}/{brand}/{model}/prices
func (h *handlers) catalogPrices(w http.ResponseWriter, r *http.Request) {
	year, ok := pathYear(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	brands, err := h.q.ListBrands(ctx, year)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	_, brandBySlug := slugMaps(brands, brandCode, brandName)
	bCode, ok := brandBySlug[r.PathValue("brand")]
	if !ok {
		http.NotFound(w, r)
		return
	}
	models, err := h.q.ListModels(ctx, year, bCode)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	_, modelBySlug := slugMaps(models, modelCode, modelName)
	mCode, ok := modelBySlug[r.PathValue("model")]
	if !ok {
		http.NotFound(w, r)
		return
	}
	hist, err := h.q.PriceHistory(ctx, bCode, mCode, year)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if len(hist) == 0 {
		http.NotFound(w, r)
		return
	}
	writeJSONOrErr(w, hist, nil)
}
```

- [ ] **Step 4: `internal/api/handlers.go` — route + `/calculate` `monthly`**

Route ekle (`NewRouter` içinde, `catalogVehicle` satırının altına):

```go
	mux.HandleFunc("GET /catalog/{year}/{brand}/{model}/prices", h.catalogPrices)
```

`calcResponse` struct'ına alan ekle:

```go
	Monthly []domain.MonthValue `json:"monthly"`
```

`calculate` handler'ında, tramer döngüsünde `domain.DatedTramer` de biriktir ve sonunda seriyi üret. Döngüde `tramers = append(...)` satırının yanına `dated` slice'ı doldur; `calc := domain.Calculate(...)`'tan sonra seriyi hesaplayıp response'a koy:

```go
	dated := make([]domain.DatedTramer, 0, len(req.Tramers))
	// ... mevcut for döngüsünün İÇİNDE, price çözüldükten sonra:
	//     dated = append(dated, domain.DatedTramer{Date: t.Date, PriceAtDate: price, Amount: t.Amount})
	// ... döngüden sonra:
	hist, err := h.q.PriceHistory(ctx, req.BrandCode, req.ModelCode, req.Year)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	dh := make([]domain.MonthPrice, 0, len(hist))
	for _, m := range hist {
		dh = append(dh, domain.MonthPrice{Period: m.Period, Price: m.Price, ValidTo: m.ValidTo})
	}
	monthly := domain.CalculateSeries(dh, dated)
```

ve `writeJSONOrErr(w, calcResponse{ ... })` çağrısına `Monthly: monthly,` ekle.

> Uygulayıcı notu: `dated` biriktirmeyi mevcut tramer for-döngüsünün içine, `price` değişkeni çözüldükten (PriceAt/EarliestPrice fallback dahil) sonra yerleştir; `tramers`'a append ile aynı yerde. Bu, `monthly`'nin tek-sayı sonucuyla aynı `PriceAtDate`'leri kullanmasını garanti eder (invariant).

- [ ] **Step 5: Testlerin geçtiğini doğrula**

Run: `go test ./...`
Expected: PASS (yeni endpoint + monthly; mevcut /calculate testi `value_with_tramer` hâlâ doğru).

- [ ] **Step 6: Commit**

```bash
git add internal/api/catalog.go internal/api/handlers.go internal/api/handlers_test.go
git commit -m "feat(be): GET .../prices endpoint + /calculate monthly serisi"
```

---

### Task 4 [BE]: Backend final doğrulama

- [ ] **Step 1:** Run: `go test ./...` → tüm paketler PASS (Docker/testcontainers gerekir).
- [ ] **Step 2:** Run: `go build ./...` → derleme başarılı.
- [ ] **Step 3:** (Varsa) `golangci-lint run` → bu branch'in dosyalarında yeni bulgu yok.
- [ ] **Step 4:** Ledger'a backend tamamlandı notu; backend branch'i PR/merge süreci (frontend deploy'undan ÖNCE deploy edilmeli — yeni endpoint canlı olmadan FE'nin `/prices` çağrısı 404 olur).

---

### Task 5 [FE]: recharts bağımlılığı + lib tipleri/client'ları

**Files:**
- Modify: `package.json` (recharts)
- Modify: `lib/api.ts` (tipler + client `getPriceHistory` + `CalcResult.monthly`)
- Modify: `lib/catalog.ts` (server `getPriceHistory`)
- Test: `lib/api.test.ts` (varsa genişlet; yoksa Task 6'daki ValueChart testi tipleri kullanır)

**Interfaces:**
- Produces: `type MonthPrice = { period: string; price: number; valid_from: string; valid_to: string }`, `type MonthValue = { period: string; tramersiz: number; tramerli: number }`, `CalcResult.monthly?: MonthValue[]`, `getPriceHistory(year, brandSlug, modelSlug)` (hem `lib/api.ts` client hem `lib/catalog.ts` server).

- [ ] **Step 1: recharts ekle**

Run (cwd `tramerli-frontend`): `npm install recharts`
(React 19 peer-dep hatası olursa: `npm install recharts --legacy-peer-deps`.)
Expected: `package.json` `dependencies`'e `recharts` eklenir, kurulum başarılı.

- [ ] **Step 2: `lib/api.ts` — tipler + `CalcResult.monthly` + client `getPriceHistory`**

`CalcResult` tipinin sonuna alan ekle ve dosyaya tipler + fonksiyon ekle:

```ts
export type MonthPrice = { period: string; price: number; valid_from: string; valid_to: string };
export type MonthValue = { period: string; tramersiz: number; tramerli: number };
```

`CalcResult` içine ekle:

```ts
  monthly?: MonthValue[];
```

Dosyaya ekle:

```ts
export function getPriceHistory(
  year: number,
  brandSlug: string,
  modelSlug: string,
): Promise<MonthPrice[]> {
  return getJSON<MonthPrice[]>(`/catalog/${year}/${brandSlug}/${modelSlug}/prices`);
}
```

(`getJSON` mevcut; `NEXT_PUBLIC_API_URL` kullanır — client tarafı.)

- [ ] **Step 3: `lib/catalog.ts` — server `getPriceHistory`**

`getVehicle`'ın altına ekle (mevcut `get<T>` + tag deseni; `MonthPrice` tipini `lib/api`'den import et):

```ts
import type { MonthPrice } from "@/lib/api";

export async function getPriceHistory(
  year: number,
  brandSlug: string,
  modelSlug: string,
): Promise<MonthPrice[]> {
  return (await get<MonthPrice[]>(`/catalog/${year}/${brandSlug}/${modelSlug}/prices`, year)) ?? [];
}
```

- [ ] **Step 4: Build doğrula (tip kontrolü)**

Run: `npm run build` (veya `npx tsc --noEmit`)
Expected: Tip hatası yok (yeni tipler/fonksiyonlar derlenir). Mevcut testler etkilenmez: `npm run test` yeşil.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json lib/api.ts lib/catalog.ts
git commit -m "feat(fe): recharts + price-history client/server + CalcResult.monthly tipleri"
```

---

### Task 6 [FE]: `ValueChart` (Recharts + SSR/SEO veri tablosu)

**Files:**
- Create: `components/ValueChart.tsx`
- Create: `components/ValueChart.test.tsx`

**Interfaces:**
- Consumes: `MonthPrice`/`MonthValue` (`lib/api`), `formatCurrency`/`formatMonthYear` (`lib/format`).
- Produces: `ValueChart({ history, series }: { history: MonthPrice[]; series?: MonthValue[] })`.

- [ ] **Step 1: Başarısız testi yaz — `components/ValueChart.test.tsx`**

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ValueChart } from "@/components/ValueChart";

const history = [
  { period: "2024-01-01", price: 1000000, valid_from: "2024-01-01", valid_to: "2024-02-01" },
  { period: "2024-02-01", price: 900000, valid_from: "2024-02-01", valid_to: "2024-03-01" },
];

describe("ValueChart", () => {
  it("renders a data table of the tramersiz history", () => {
    render(<ValueChart history={history} />);
    expect(screen.getByText(/Ocak 2024/i)).toBeInTheDocument();
    expect(screen.getByText(/Şubat 2024/i)).toBeInTheDocument();
    expect(screen.getByText(/1\.000\.000/)).toBeInTheDocument();
  });

  it("adds a tramerli column when series is given", () => {
    render(
      <ValueChart
        history={history}
        series={[
          { period: "2024-01-01", tramersiz: 1000000, tramerli: 1000000 },
          { period: "2024-02-01", tramersiz: 900000, tramerli: 810000 },
        ]}
      />,
    );
    expect(screen.getByText(/810\.000/)).toBeInTheDocument();
  });

  it("renders nothing with fewer than two points", () => {
    const { container } = render(<ValueChart history={history.slice(0, 1)} />);
    expect(container).toBeEmptyDOMElement();
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- ValueChart`
Expected: FAIL ("Cannot find module '@/components/ValueChart'").

- [ ] **Step 3: `components/ValueChart.tsx`'i yaz**

```tsx
"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  type TooltipProps,
} from "recharts";
import type { MonthPrice, MonthValue } from "@/lib/api";
import { formatCurrency, formatMonthYear } from "@/lib/format";

type Row = { period: string; tramersiz: number; tramerli?: number };

export function ValueChart({
  history,
  series,
}: {
  history: MonthPrice[];
  series?: MonthValue[];
}) {
  if (!history || history.length < 2) return null;

  const tramerliByPeriod = new Map((series ?? []).map((s) => [s.period, s.tramerli]));
  const hasTramerli = (series?.length ?? 0) > 0;
  const rows: Row[] = history.map((h) => ({
    period: h.period,
    tramersiz: h.price,
    tramerli: tramerliByPeriod.get(h.period),
  }));

  return (
    <section aria-label="Değer-zaman grafiği" className="mt-5">
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 8, left: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="period"
              tickFormatter={(p: string) => formatMonthYear(p)}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(v: number) => `₺${Math.round(v / 1000)}B`}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              width={56}
            />
            <Tooltip content={<ChartTooltip />} />
            <Line type="monotone" dataKey="tramersiz" name="Tramersiz" stroke="var(--primary)" strokeWidth={2} dot={false} />
            {hasTramerli && (
              <Line type="monotone" dataKey="tramerli" name="Tramerli" stroke="var(--gold)" strokeWidth={2} dot={false} connectNulls />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Aylara göre değer</caption>
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="py-1.5 font-medium">Dönem</th>
            <th className="py-1.5 text-right font-medium">Tramersiz</th>
            {hasTramerli && <th className="py-1.5 text-right font-medium">Tramerli</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.period} className="border-b border-border/60">
              <td className="py-1.5 text-muted-foreground">{formatMonthYear(r.period)}</td>
              <td className="py-1.5 text-right tabular-nums">{formatCurrency(r.tramersiz)}</td>
              {hasTramerli && (
                <td className="py-1.5 text-right tabular-nums text-gold-deep">
                  {r.tramerli != null ? formatCurrency(r.tramerli) : "—"}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ChartTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow">
      <div className="mb-1 font-semibold text-foreground">{formatMonthYear(String(label))}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex justify-between gap-3">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="tabular-nums">{formatCurrency(Number(p.value))}</span>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- ValueChart`
Expected: PASS (3 test — tablo assert'leri; Recharts jsdom'da 0 genişlik verir ama tabloya bakıyoruz).

- [ ] **Step 5: Commit**

```bash
git add components/ValueChart.tsx components/ValueChart.test.tsx
git commit -m "feat(fe): ValueChart (recharts çizgi grafiği + SSR/SEO veri tablosu)"
```

---

### Task 7 [FE]: `VehicleCalculator` entegrasyonu

**Files:**
- Modify: `components/VehicleCalculator.tsx`
- Modify: `components/VehicleCalculator.test.tsx` (varsa; yoksa Create hafif test)

**Interfaces:**
- Consumes: `ValueChart` (Task 6), `getPriceHistory` (`lib/api`, Task 5), `CalcResult.monthly`.
- Produces: `VehicleCalculator` yeni opsiyonel prop `priceHistory?: MonthPrice[]`.

- [ ] **Step 1: `components/VehicleCalculator.tsx` — priceHistory prop + ValueChart**

Mevcut bileşene ekle: yeni opsiyonel prop `priceHistory`; prop yoksa araç koduyla client-fetch (mount'ta); `result` geldiğinde `result.monthly`'yi `series` olarak geçir.

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { TramerRows } from "@/components/TramerRows";
import { ResultCard } from "@/components/ResultCard";
import { ValueChart } from "@/components/ValueChart";
import {
  calculate,
  getPriceHistory,
  type Tramer,
  type CalcResult,
  type CalcRequest,
  type MonthPrice,
} from "@/lib/api";
import { trackCalculate } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

type BrandProp = { code: number; name: string; slug: string };
type ModelProp = { code: number; name: string; slug: string };

interface VehicleCalculatorProps {
  year: number;
  brand: BrandProp;
  model: ModelProp;
  priceHistory?: MonthPrice[];
}

export function VehicleCalculator({ year, brand, model, priceHistory }: VehicleCalculatorProps) {
  const [tramers, setTramers] = useState<Tramer[]>([]);
  const [result, setResult] = useState<CalcResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<MonthPrice[]>(priceHistory ?? []);

  useEffect(() => {
    if (priceHistory && priceHistory.length > 0) return;
    let active = true;
    getPriceHistory(year, brand.slug, model.slug)
      .then((h) => active && setHistory(h))
      .catch(() => active && setHistory([]));
    return () => {
      active = false;
    };
  }, [year, brand.slug, model.slug, priceHistory]);

  const onTramersChange = useCallback((t: Tramer[]) => {
    setTramers(t);
    setResult(null);
  }, []);

  async function onCalculate() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const req: CalcRequest = {
        brand_code: brand.code,
        model_code: model.code,
        year,
        tramers,
      };
      const res = await calculate(req);
      setResult(res);
      trackCalculate(req, res, { brand: brand.name, model: model.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bir hata oluştu");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <span aria-hidden="true">🛠️</span> Tramer kayıtları
            </div>
            <span className="text-xs text-muted-foreground">opsiyonel</span>
          </div>
          <TramerRows vehicleYear={year} onChange={onTramersChange} />
        </CardContent>
      </Card>

      <div>
        <Button
          onClick={onCalculate}
          disabled={loading}
          className="h-12 w-full text-base shadow-[0_6px_16px_rgba(30,58,95,0.18)]"
        >
          {loading ? "Hesaplanıyor…" : "Hesapla"}
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {result && <ResultCard result={result} />}

      <ValueChart history={history} series={result?.monthly} />
    </div>
  );
}
```

> Not: `VehicleCalculator`'ın mevcut prop tipi `{code,name}` idi; `slug` eklendi. Çağıran programatik sayfa zaten `v.brand`/`v.model`'i (slug içeren `CatalogItem`) veriyor — Task 8'de prop geçişi `brand={v.brand} model={v.model}` olarak güncellenir (slug dahil).

- [ ] **Step 2: Test — `components/VehicleCalculator.test.tsx`**

Mevcut test varsa `getPriceHistory` mock'u ekle ve `priceHistory` prop'uyla tablonun render olduğunu doğrula; yoksa oluştur:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VehicleCalculator } from "@/components/VehicleCalculator";

vi.mock("@/lib/api", async (orig) => {
  const actual = await orig<typeof import("@/lib/api")>();
  return { ...actual, getPriceHistory: vi.fn(async () => []), calculate: vi.fn() };
});

const history = [
  { period: "2024-01-01", price: 1000000, valid_from: "2024-01-01", valid_to: "2024-02-01" },
  { period: "2024-02-01", price: 900000, valid_from: "2024-02-01", valid_to: "2024-03-01" },
];

describe("VehicleCalculator value chart", () => {
  it("renders the price-history table from the priceHistory prop", () => {
    render(
      <VehicleCalculator
        year={2024}
        brand={{ code: 3, name: "ALFA", slug: "alfa" }}
        model={{ code: 143, name: "147", slug: "147" }}
        priceHistory={history}
      />,
    );
    expect(screen.getByText(/Ocak 2024/i)).toBeInTheDocument();
    expect(screen.getByText(/Şubat 2024/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Testleri doğrula**

Run: `npm run test -- VehicleCalculator`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add components/VehicleCalculator.tsx components/VehicleCalculator.test.tsx
git commit -m "feat(fe): VehicleCalculator'a değer grafiği (priceHistory prop + monthly overlay)"
```

---

### Task 8 [FE]: Programatik sayfa — SSR fiyat geçmişi + freshness + benzersiz paragraf

**Files:**
- Modify: `app/hesapla/[year]/[brand]/[model]/page.tsx`
- Modify: `app/hesapla/[year]/[brand]/[model]/page.test.tsx`

**Interfaces:**
- Consumes: `getPriceHistory` (`lib/catalog`, Task 5), `VehicleCalculator` `priceHistory` prop (Task 7), `formatCurrency`/`formatMonthYear` (`lib/format`).

- [ ] **Step 1: `page.tsx` — SSR fiyat geçmişi + VehicleCalculator prop + freshness + paragraf**

Importlara `getPriceHistory` ve `formatMonthYear` ekle. `getVehicle`'dan sonra fiyat geçmişini de çek:

```tsx
import { getVehicle, getCatalogModels, getPriceHistory } from "@/lib/catalog";
import { formatCurrency, formatPriceValidity, formatMonthYear } from "@/lib/format";
```

Sayfa gövdesinde (`const catalogModels = ...` yanına):

```tsx
  const priceHistory = await getPriceHistory(v.year, v.brand.slug, v.model.slug);
```

H1 `<header>` bloğunun altına **benzersiz şablon-paragraf** + freshness ekle:

```tsx
      <p className="text-[15px] leading-relaxed text-muted-foreground">
        {v.year} {v.brand.name} {v.model.name} için güncel TSB kasko referans değeri{" "}
        <span className="font-semibold text-foreground">{formatCurrency(v.current_price)}</span>;{" "}
        {formatMonthYear(v.price_valid_from)} dönemine aittir. Tramer kaydınızı girerek tramer
        etkisini ve değerin aylara göre seyrini görebilirsiniz.
      </p>
      <p className="text-xs text-muted-foreground">
        Kaynak: TSB Kasko Değer Listesi · {formatMonthYear(v.price_valid_from)} dönemi · güncel
      </p>
```

`VehicleCalculator` çağrısını `priceHistory` ile güncelle:

```tsx
      <VehicleCalculator year={v.year} brand={v.brand} model={v.model} priceHistory={priceHistory} />
```

(`v.brand`/`v.model` zaten `slug` içeren `CatalogItem` — Task 7'nin `slug` prop'unu karşılar.)

- [ ] **Step 2: `page.test.tsx` — mock + assert güncelle**

Mevcut `vi.mock("@/lib/catalog", ...)` bloğuna `getPriceHistory` ekle ve freshness/paragraf + tablo assert'i ekle:

```tsx
vi.mock("@/lib/catalog", () => ({
  getVehicle: vi.fn().mockResolvedValue({
    year: 2020, brand: { code: 3, name: "BMW", slug: "bmw" }, model: { code: 520, name: "520I", slug: "520i" },
    current_price: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2019, 2020, 2021] }),
  getCatalogModels: vi.fn().mockResolvedValue([{ code: 520, name: "520I", slug: "520i" }]),
  getPriceHistory: vi.fn().mockResolvedValue([
    { period: "2026-05-01", price: 1700000, valid_from: "2026-05-01", valid_to: "2026-06-01" },
    { period: "2026-06-01", price: 1650000, valid_from: "2026-06-01", valid_to: "2026-07-01" },
  ]),
}));
```

Yeni bir test ekle (mevcut H1 testinin yanına):

```tsx
it("shows the freshness stamp and the price-history table (SSR/SEO content)", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }) });
  render(ui);
  expect(screen.getByText(/Haziran 2026 dönemi/i)).toBeInTheDocument();
  expect(screen.getByText(/Mayıs 2026/i)).toBeInTheDocument(); // tablo satırı
});
```

(Not: `VehicleCalculator` mock'lu mu test ediliyor? Mevcut testte `vi.mock("@/components/VehicleCalculator", ...)` ile stub'lanıyordu. ValueChart programatik sayfada `VehicleCalculator` içinde render olduğu için, bu testte ya `VehicleCalculator` mock'unu kaldırıp gerçeğini kullan — `getPriceHistory` client mock'u + tablo SSR'da — ya da freshness/paragraf assert'ini (sayfanın kendi gövdesinde, calculator'dan bağımsız) yeterli say. **Öneri:** freshness + paragraf sayfanın kendi JSX'inde olduğundan, `VehicleCalculator` stub'ı KALSIN; tablo assert'i yerine freshness/paragraf assert'i kullan — tablo entegrasyonu Task 7'de doğrulandı.)

Bu nedenle yukarıdaki testte tablo satırı assert'ini freshness/paragraf ile sınırla:

```tsx
  expect(screen.getByText(/Haziran 2026 dönemi/i)).toBeInTheDocument();
  expect(screen.getByText(/güncel TSB kasko referans değeri/i)).toBeInTheDocument();
```

- [ ] **Step 3: Testleri doğrula**

Run: `npm run test -- "\[model\]/page"`
Expected: PASS (H1 + freshness/paragraf; mevcut testler korunur).

- [ ] **Step 4: Commit**

```bash
git add "app/hesapla/[year]/[brand]/[model]/page.tsx" "app/hesapla/[year]/[brand]/[model]/page.test.tsx"
git commit -m "feat(fe): programatik sayfa SSR fiyat geçmişi + freshness + benzersiz paragraf"
```

---

### Task 9 [FE]: İnteraktif `/hesapla` — grafik

**Files:**
- Modify: `app/hesapla/page.tsx`
- Modify: `app/hesapla/page.test.tsx` (mock + opsiyonel assert)

**Interfaces:**
- Consumes: `getPriceHistory` (`lib/api`, client), `ValueChart` (Task 6), `CalcResult.monthly`.

- [ ] **Step 1: `app/hesapla/page.tsx` — araç seçilince fiyat geçmişi + ValueChart**

Importlara `ValueChart` ve `getPriceHistory` ekle. State'e `history` ekle; araç tamamlanınca (slug'lar dolu) fetch et; `result` ile birlikte `<ValueChart history={history} series={result?.monthly} />` render et (sonuç kartının altına).

```tsx
import { ValueChart } from "@/components/ValueChart";
import { getPriceHistory, type MonthPrice } from "@/lib/api";
// ...
  const [history, setHistory] = useState<MonthPrice[]>([]);
// vehicle değiştiğinde (mevcut useEffect'in yanına ya da içine):
  useEffect(() => {
    const { year, brandSlug, modelSlug } = vehicle;
    if (year && brandSlug && modelSlug) {
      let active = true;
      getPriceHistory(year, brandSlug, modelSlug)
        .then((h) => active && setHistory(h))
        .catch(() => active && setHistory([]));
      return () => { active = false; };
    }
    setHistory([]);
  }, [vehicle]);
// JSX'te {result && <ResultCard .../>} satırının altına:
      <ValueChart history={history} series={result?.monthly} />
```

(`MonthPrice` import'u tek; mevcut `CalcResult` import satırına `getPriceHistory`/`MonthPrice`'ı ekle.)

- [ ] **Step 2: `app/hesapla/page.test.tsx` — mock güncelle**

Mevcut `vi.mock("@/lib/api", ...)` bloğuna `getPriceHistory: vi.fn(async () => [])` ekle (akış testleri kırılmasın). Mevcut akış/sonuç testleri aynen geçer.

- [ ] **Step 3: Testleri doğrula**

Run: `npm run test -- "hesapla/page"`
Expected: PASS (akış + URL-sync + sonuç; grafik boş history'de gizli, akışı bozmaz).

- [ ] **Step 4: Commit**

```bash
git add app/hesapla/page.tsx app/hesapla/page.test.tsx
git commit -m "feat(fe): interaktif /hesapla'da değer-zaman grafiği"
```

---

### Task 10 [FE]: Frontend final doğrulama

- [ ] **Step 1:** Run: `npm run test` → tüm testler PASS.
- [ ] **Step 2:** Run: `npm run lint && npm run build` → bu branch dosyalarında yeni lint hatası yok; build başarılı (recharts dahil).
- [ ] **Step 3:** Statik/SSR doğrulama: `npm run build` sonrası bir programatik sayfanın prerender HTML'inde **freshness damgası + benzersiz paragraf + fiyat-geçmişi tablosu** bulunduğunu doğrula (grafiğin SVG'si client-hydrate; SEO içeriği tablodadır). Örn:
  `grep -rl "güncel TSB kasko referans değeri" .next/server/app 2>/dev/null | head`
- [ ] **Step 4:** Canlı doğrulama (mümkünse): backend yeni endpoint'i deploy edildikten SONRA frontend; bir araç sayfasında grafik + tramer girip "Hesapla" → tramerli çizgi/tablo overlay. (Backend canlı değilse `/prices` 404 → grafik zarifçe gizli.)

---

## Self-Review

**Spec coverage:**
- Backend `GET …/prices` (cacheable) → Task 3. ✓
- Backend `/calculate` `monthly` → Task 3. ✓
- `domain.CalculateSeries` (formül + edge + invariant) → Task 1. ✓
- `Store.PriceHistory` + Querier + fakeStore → Task 2. ✓
- Frontend `getPriceHistory` (client+server) + tipler + `CalcResult.monthly` → Task 5. ✓
- `ValueChart` (Recharts + SSR/SEO tablo + boş-durum) → Task 6. ✓
- `VehicleCalculator` entegrasyon (priceHistory prop + monthly overlay) → Task 7. ✓
- Programatik sayfa SSR + freshness + benzersiz paragraf → Task 8. ✓
- İnteraktif `/hesapla` grafik → Task 9. ✓
- recharts bağımlılığı → Task 5. ✓
- Test (domain invariant, store, api, ValueChart tablo, entegrasyon, SSR) → Task 1/2/3/6/7/8/9. ✓
- Doğrulama (BE + FE) → Task 4/10. ✓

**Placeholder taraması:** Tüm kod adımları tam. Store testindeki `seed`/örnek değerler bilinçli olarak "mevcut store_test.go seed'ine bağla" notuyla bırakıldı (uydurma seed yazmamak için) — uygulayıcı mevcut helper'ı kullanır; bu bir placeholder değil, mevcut-kod referansıdır.

**Tip/isim tutarlılığı:** `domain.MonthPrice/DatedTramer/MonthValue` (Task 1) → handler (Task 3) aynı; `db.MonthPrice`/`PriceHistory` (Task 2) → Querier/handler aynı; FE `MonthPrice/MonthValue/CalcResult.monthly/getPriceHistory` (Task 5) → ValueChart/VehicleCalculator/sayfalar (Task 6-9) aynı. `VehicleCalculator` prop'una `slug` eklendi (Task 7) ve çağıran `v.brand`/`v.model` zaten slug içerir (Task 8). ✓

**Kapsam:** Faz 2-B (grafik + bundle SEO) ile sınırlı; tramer-oranı statik tablosu / hub zenginleştirme dışarıda. ✓

**Sıralama:** Backend (Task 1-4) önce deploy edilmeli; frontend (Task 5-10) yeni endpoint'e bağımlı. Canlıda backend → frontend sırası.
