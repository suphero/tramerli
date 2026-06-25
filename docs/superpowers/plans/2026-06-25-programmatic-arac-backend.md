# Programmatic Araç Sayfaları — Plan 1/2: Backend Katalog API

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `tramerli-backend`'e, `model_years` tablosunu kaynak alan ve slug'ları üreten/çözen salt-okunur katalog uçları eklemek; böylece frontend programmatic araç sayfalarını besleyebilsin.

**Architecture:** Saf `Slugify` fonksiyonu `internal/domain`'e; slug↔kod eşleme/çakışma mantığı `internal/api`'ye (generic helper) gelir. Yeni store sorguları (`ModelYears`, `YearPairs`) mevcut `pgxpool` desenini izler. Katalog handler'ları mevcut `ListBrands`/`ListModels`/`CurrentPrice` + yeni sorgular üzerine kurulur ve `NewRouter`'a additive route'larla bağlanır.

**Tech Stack:** Go 1.26, `net/http` (Go 1.22 pattern ServeMux), `pgx/v5` + `pgxpool`, testcontainers-go (store testleri), `httptest` + `fakeStore` (handler testleri).

## Global Constraints

- Go 1.26; mevcut paket yapısı korunur (`internal/domain`, `internal/db`, `internal/api`).
- **Mevcut route'lar değişmez** (`/years`, `/years/{year}/brands`, `/years/{year}/brands/{brand}/models`, `POST /calculate`). Katalog uçları **additive**.
- `Querier` arayüzü genişletilince **`handlers_test.go` içindeki `fakeStore` da güncellenir** (yoksa derlenmez).
- **Slug kuralı (verbatim):** küçük harf; Türkçe sadeleştir (`ç→c, ğ→g, ı→i, ö→o, ş→s, ü→u`, büyük biçimleri dahil); alfanümerik olmayan → tek `-`; baş/son `-` kırp.
- **Çakışma kuralı:** aynı kapsamda aynı slug'a düşen isimler, **koda göre artan** sırada; ilki bare slug, sonrakiler `-<code>` eki.
- Store testleri testcontainers + `migrations/0001_init.up.sql` şemasını uygular; seed `s.pool.Exec` ile yapılır (mevcut `newTestStore` deseni).
- Şema kolonları: `years(year)`, `brands(code,name)`, `brand_years(year,brand_code)`, `models(brand_code,code,name)`, `model_years(year,brand_code,model_code)`, `insurance_prices(brand_code,model_code,year,period,valid_from,valid_to,price)`.

---

### Task 1: Türkçe Slugify (saf fonksiyon)

**Files:**
- Create: `internal/domain/slug.go`
- Test: `internal/domain/slug_test.go`

**Interfaces:**
- Produces: `func domain.Slugify(s string) string`

- [ ] **Step 1: Write the failing test**

```go
package domain

import "testing"

func TestSlugify(t *testing.T) {
	cases := map[string]string{
		"520I":             "520i",
		"318i SALON E46":   "318i-salon-e46",
		"X5 3.0iA":         "x5-3-0ia",
		"M3 CABRIO":        "m3-cabrio",
		"Şahin Ünlü":       "sahin-unlu",
		"  ÇİFT  KATLI  ":  "cift-katli",
		"":                 "",
	}
	for in, want := range cases {
		if got := Slugify(in); got != want {
			t.Errorf("Slugify(%q) = %q, want %q", in, got, want)
		}
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./internal/domain/ -run TestSlugify -v`
Expected: FAIL — `undefined: Slugify`.

- [ ] **Step 3: Write minimal implementation**

```go
package domain

import "strings"

// trReplacer maps Turkish letters (both cases) to ASCII before lowercasing.
var trReplacer = strings.NewReplacer(
	"ç", "c", "Ç", "c",
	"ğ", "g", "Ğ", "g",
	"ı", "i", "İ", "i",
	"ö", "o", "Ö", "o",
	"ş", "s", "Ş", "s",
	"ü", "u", "Ü", "u",
)

// Slugify converts a brand/model name into a URL-safe slug. Turkish letters are
// transliterated; runs of non-alphanumerics collapse to a single dash; leading
// and trailing dashes are trimmed.
func Slugify(s string) string {
	s = trReplacer.Replace(s)
	s = strings.ToLower(s)
	var b strings.Builder
	prevDash := false
	for _, r := range s {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			prevDash = false
		} else if b.Len() > 0 && !prevDash {
			b.WriteByte('-')
			prevDash = true
		}
	}
	return strings.TrimRight(b.String(), "-")
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./internal/domain/ -run TestSlugify -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add internal/domain/slug.go internal/domain/slug_test.go
git commit -m "feat(backend): add Turkish-aware Slugify"
```

---

### Task 2: Slug eşleme + çakışma çözümü (api helper)

**Files:**
- Create: `internal/api/slug.go`
- Test: `internal/api/slug_test.go`

**Interfaces:**
- Consumes: `domain.Slugify`, `db.Brand{Code,Name}`, `db.Model{Code,Name}`
- Produces:
  - `func slugMaps[T any](items []T, codeOf func(T) int, nameOf func(T) string) (slugByCode map[int]string, codeBySlug map[string]int)`
  - `func brandCode(db.Brand) int`, `func brandName(db.Brand) string`
  - `func modelCode(db.Model) int`, `func modelName(db.Model) string`

- [ ] **Step 1: Write the failing test**

```go
package api

import (
	"testing"

	"tramerli-backend/internal/db"
)

func TestSlugMaps_Collision(t *testing.T) {
	// Two models slugify to the same "rs3"; lower code keeps bare slug,
	// higher code gets the "-<code>" suffix.
	models := []db.Model{{Code: 50, Name: "RS3"}, {Code: 20, Name: "RS3"}, {Code: 30, Name: "M3"}}
	slugByCode, codeBySlug := slugMaps(models, modelCode, modelName)

	if slugByCode[20] != "rs3" {
		t.Fatalf("code 20 slug = %q, want rs3 (lowest code keeps bare)", slugByCode[20])
	}
	if slugByCode[50] != "rs3-50" {
		t.Fatalf("code 50 slug = %q, want rs3-50 (collision suffix)", slugByCode[50])
	}
	if codeBySlug["rs3"] != 20 || codeBySlug["rs3-50"] != 50 || codeBySlug["m3"] != 30 {
		t.Fatalf("reverse map wrong: %+v", codeBySlug)
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./internal/api/ -run TestSlugMaps -v`
Expected: FAIL — `undefined: slugMaps`.

- [ ] **Step 3: Write minimal implementation**

```go
package api

import (
	"sort"
	"strconv"

	"tramerli-backend/internal/db"
	"tramerli-backend/internal/domain"
)

// slugMaps builds canonical slugs for a set of (code, name) items.
// Deterministic: items are visited in ascending code order; the first claimant
// of a slug keeps the bare form, later collisions get a "-<code>" suffix.
// Returns slugByCode (to build links) and codeBySlug (to resolve a URL segment).
func slugMaps[T any](items []T, codeOf func(T) int, nameOf func(T) string) (map[int]string, map[string]int) {
	order := make([]int, len(items))
	for i := range order {
		order[i] = i
	}
	sort.Slice(order, func(a, b int) bool { return codeOf(items[order[a]]) < codeOf(items[order[b]]) })

	slugByCode := make(map[int]string, len(items))
	codeBySlug := make(map[string]int, len(items))
	for _, i := range order {
		code := codeOf(items[i])
		base := domain.Slugify(nameOf(items[i]))
		if base == "" {
			base = strconv.Itoa(code)
		}
		slug := base
		if _, taken := codeBySlug[slug]; taken {
			slug = base + "-" + strconv.Itoa(code)
		}
		slugByCode[code] = slug
		codeBySlug[slug] = code
	}
	return slugByCode, codeBySlug
}

func brandCode(b db.Brand) int    { return b.Code }
func brandName(b db.Brand) string { return b.Name }
func modelCode(m db.Model) int    { return m.Code }
func modelName(m db.Model) string { return m.Name }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./internal/api/ -run TestSlugMaps -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add internal/api/slug.go internal/api/slug_test.go
git commit -m "feat(backend): add slug maps with deterministic collision suffix"
```

---

### Task 3: `Store.ModelYears` (bir modelin var olduğu yıllar)

**Files:**
- Modify: `internal/db/store.go` (append method)
- Test: `internal/db/store_test.go` (append test)

**Interfaces:**
- Produces: `func (s *Store) ModelYears(ctx context.Context, brand, model int) ([]int, error)` — yıllar artan sırada.

- [ ] **Step 1: Write the failing test**

```go
func TestModelYears(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	// newTestStore seeds (brand 3, model 143) for 2020. Add 2019 and 2021.
	for _, stmt := range []string{
		`INSERT INTO years(year) VALUES (2019),(2021)`,
		`INSERT INTO model_years(year,brand_code,model_code) VALUES (2019,3,143),(2021,3,143)`,
	} {
		if _, err := s.pool.Exec(ctx, stmt); err != nil {
			t.Fatalf("seed: %v", err)
		}
	}

	years, err := s.ModelYears(ctx, 3, 143)
	if err != nil {
		t.Fatal(err)
	}
	if len(years) != 3 || years[0] != 2019 || years[1] != 2020 || years[2] != 2021 {
		t.Fatalf("ModelYears = %v, want [2019 2020 2021]", years)
	}

	none, err := s.ModelYears(ctx, 3, 999)
	if err != nil {
		t.Fatal(err)
	}
	if len(none) != 0 {
		t.Fatalf("ModelYears(unknown) = %v, want empty", none)
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./internal/db/ -run TestModelYears -v`
Expected: FAIL — `s.ModelYears undefined`.

- [ ] **Step 3: Write minimal implementation**

Append to `internal/db/store.go`:

```go
// ModelYears returns every year in which this brand+model has data, ascending.
func (s *Store) ModelYears(ctx context.Context, brand, model int) ([]int, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT year FROM model_years
		 WHERE brand_code = $1 AND model_code = $2 ORDER BY year`, brand, model)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []int
	for rows.Next() {
		var y int
		if err := rows.Scan(&y); err != nil {
			return nil, err
		}
		out = append(out, y)
	}
	return out, rows.Err()
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./internal/db/ -run TestModelYears -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add internal/db/store.go internal/db/store_test.go
git commit -m "feat(backend): add Store.ModelYears"
```

---

### Task 4: `Store.YearPairs` + `db.Pair` (sitemap enumerasyonu)

**Files:**
- Modify: `internal/db/store.go` (add type + method)
- Test: `internal/db/store_test.go` (append test)

**Interfaces:**
- Produces:
  - `type db.Pair struct { BrandCode int; BrandName string; ModelCode int; ModelName string }`
  - `func (s *Store) YearPairs(ctx context.Context, year int) ([]Pair, error)` — marka adı, sonra model adına göre sıralı.

- [ ] **Step 1: Write the failing test**

```go
func TestYearPairs(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	// newTestStore seeds (3,'ALFA') / model (3,143,'147') for 2020.
	// Add a second model so ordering is exercised.
	for _, stmt := range []string{
		`INSERT INTO models(brand_code,code,name) VALUES (3,200,'159')`,
		`INSERT INTO model_years(year,brand_code,model_code) VALUES (2020,3,200)`,
	} {
		if _, err := s.pool.Exec(ctx, stmt); err != nil {
			t.Fatalf("seed: %v", err)
		}
	}

	pairs, err := s.YearPairs(ctx, 2020)
	if err != nil {
		t.Fatal(err)
	}
	if len(pairs) != 2 {
		t.Fatalf("YearPairs len = %d, want 2 (%+v)", len(pairs), pairs)
	}
	if pairs[0].ModelName != "147" || pairs[1].ModelName != "159" {
		t.Fatalf("YearPairs order = %+v, want 147 then 159", pairs)
	}
	if pairs[0].BrandName != "ALFA" || pairs[0].BrandCode != 3 || pairs[0].ModelCode != 143 {
		t.Fatalf("YearPairs[0] = %+v", pairs[0])
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./internal/db/ -run TestYearPairs -v`
Expected: FAIL — `s.YearPairs undefined` / `db.Pair` undefined.

- [ ] **Step 3: Write minimal implementation**

Append to `internal/db/store.go`:

```go
// Pair is one (brand, model) combination valid for a given year, with names
// (for slug generation in the API layer).
type Pair struct {
	BrandCode int    `json:"brand_code"`
	BrandName string `json:"brand_name"`
	ModelCode int    `json:"model_code"`
	ModelName string `json:"model_name"`
}

// YearPairs returns every (brand, model) combination that has data in year,
// ordered by brand name then model name.
func (s *Store) YearPairs(ctx context.Context, year int) ([]Pair, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT b.code, b.name, m.code, m.name
		 FROM model_years my
		 JOIN brands b ON b.code = my.brand_code
		 JOIN models m ON m.brand_code = my.brand_code AND m.code = my.model_code
		 WHERE my.year = $1
		 ORDER BY b.name, m.name`, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Pair
	for rows.Next() {
		var p Pair
		if err := rows.Scan(&p.BrandCode, &p.BrandName, &p.ModelCode, &p.ModelName); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./internal/db/ -run TestYearPairs -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add internal/db/store.go internal/db/store_test.go
git commit -m "feat(backend): add Store.YearPairs for sitemap enumeration"
```

---

### Task 5: Katalog handler'ları + route'lar + Querier genişletme

**Files:**
- Modify: `internal/api/handlers.go` (extend `Querier`, add routes)
- Create: `internal/api/catalog.go` (handlers + response types)
- Test: `internal/api/handlers_test.go` (extend `fakeStore`, add catalog tests)

**Interfaces:**
- Consumes: `slugMaps`, `brandCode/brandName/modelCode/modelName` (Task 2); `db.Pair` (Task 4); store methods `ListBrands`, `ListModels`, `CurrentPrice`, `ModelYears`, `YearPairs`.
- Produces routes: `GET /catalog/{year}`, `GET /catalog/{year}/urls`, `GET /catalog/{year}/{brand}`, `GET /catalog/{year}/{brand}/{model}`.

- [ ] **Step 1: Extend the `Querier` interface and `fakeStore`, then write failing tests**

In `internal/api/handlers.go`, add to the `Querier` interface (after `CurrentPrice`):

```go
	ModelYears(ctx context.Context, brand, model int) ([]int, error)
	YearPairs(ctx context.Context, year int) ([]db.Pair, error)
```

In `internal/api/handlers_test.go`, add to `fakeStore`:

```go
func (fakeStore) ModelYears(context.Context, int, int) ([]int, error) { return []int{2020}, nil }
func (fakeStore) YearPairs(context.Context, int) ([]db.Pair, error) {
	return []db.Pair{{BrandCode: 3, BrandName: "ALFA", ModelCode: 143, ModelName: "147"}}, nil
}
```

Append the catalog tests to `internal/api/handlers_test.go`:

```go
func TestCatalogBrands(t *testing.T) {
	r := NewRouter(fakeStore{})
	req := httptest.NewRequest(http.MethodGet, "/catalog/2020", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("status %d", w.Code)
	}
	body := w.Body.String()
	if !strings.Contains(body, `"slug":"alfa"`) || !strings.Contains(body, `"ALFA"`) {
		t.Fatalf("body: %s", body)
	}
}

func TestCatalogVehicle(t *testing.T) {
	r := NewRouter(fakeStore{})
	req := httptest.NewRequest(http.MethodGet, "/catalog/2020/alfa/147", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("status %d body %s", w.Code, w.Body.String())
	}
	var got struct {
		CurrentPrice int64 `json:"current_price"`
		Years        []int `json:"years"`
		Model        struct{ Slug string `json:"slug"` } `json:"model"`
	}
	if err := json.NewDecoder(w.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if got.CurrentPrice != 2000000 || got.Model.Slug != "147" || len(got.Years) != 1 || got.Years[0] != 2020 {
		t.Fatalf("vehicle resp = %+v", got)
	}
}

func TestCatalogVehicle_NotFound(t *testing.T) {
	r := NewRouter(fakeStore{})
	req := httptest.NewRequest(http.MethodGet, "/catalog/2020/alfa/nonexistent", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 404 {
		t.Fatalf("status %d, want 404", w.Code)
	}
}

func TestCatalogURLs(t *testing.T) {
	r := NewRouter(fakeStore{})
	req := httptest.NewRequest(http.MethodGet, "/catalog/2020/urls", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("status %d", w.Code)
	}
	if !strings.Contains(w.Body.String(), `"brand_slug":"alfa"`) ||
		!strings.Contains(w.Body.String(), `"model_slug":"147"`) {
		t.Fatalf("body: %s", w.Body.String())
	}
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `go test ./internal/api/ -run TestCatalog -v`
Expected: FAIL (compile error: catalog handlers/routes undefined).

- [ ] **Step 3: Add the routes in `NewRouter`**

In `internal/api/handlers.go`, inside `NewRouter`, after the `POST /calculate` line:

```go
	mux.HandleFunc("GET /catalog/{year}", h.catalogBrands)
	mux.HandleFunc("GET /catalog/{year}/urls", h.catalogURLs)
	mux.HandleFunc("GET /catalog/{year}/{brand}", h.catalogModels)
	mux.HandleFunc("GET /catalog/{year}/{brand}/{model}", h.catalogVehicle)
```

- [ ] **Step 4: Create `internal/api/catalog.go` with the handlers**

```go
package api

import (
	"net/http"
	"strconv"

	"tramerli-backend/internal/db"
)

type slugItem struct {
	Code int    `json:"code"`
	Name string `json:"name"`
	Slug string `json:"slug"`
}

type vehicleResponse struct {
	Year           int      `json:"year"`
	Brand          slugItem `json:"brand"`
	Model          slugItem `json:"model"`
	CurrentPrice   int64    `json:"current_price"`
	PriceValidFrom string   `json:"price_valid_from"`
	PriceValidTo   string   `json:"price_valid_to"`
	Years          []int    `json:"years"`
}

type urlPair struct {
	BrandSlug string `json:"brand_slug"`
	ModelSlug string `json:"model_slug"`
}

func pathYear(w http.ResponseWriter, r *http.Request) (int, bool) {
	year, err := strconv.Atoi(r.PathValue("year"))
	if err != nil {
		http.Error(w, "invalid year", http.StatusBadRequest)
		return 0, false
	}
	return year, true
}

// GET /catalog/{year}
func (h *handlers) catalogBrands(w http.ResponseWriter, r *http.Request) {
	year, ok := pathYear(w, r)
	if !ok {
		return
	}
	brands, err := h.q.ListBrands(r.Context(), year)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	slugByCode, _ := slugMaps(brands, brandCode, brandName)
	out := make([]slugItem, 0, len(brands))
	for _, b := range brands {
		out = append(out, slugItem{Code: b.Code, Name: b.Name, Slug: slugByCode[b.Code]})
	}
	writeJSONOrErr(w, out, nil)
}

// GET /catalog/{year}/{brand}
func (h *handlers) catalogModels(w http.ResponseWriter, r *http.Request) {
	year, ok := pathYear(w, r)
	if !ok {
		return
	}
	brands, err := h.q.ListBrands(r.Context(), year)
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
	models, err := h.q.ListModels(r.Context(), year, bCode)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	slugByCode, _ := slugMaps(models, modelCode, modelName)
	out := make([]slugItem, 0, len(models))
	for _, m := range models {
		out = append(out, slugItem{Code: m.Code, Name: m.Name, Slug: slugByCode[m.Code]})
	}
	writeJSONOrErr(w, out, nil)
}

// GET /catalog/{year}/{brand}/{model}
func (h *handlers) catalogVehicle(w http.ResponseWriter, r *http.Request) {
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
	brandSlugByCode, brandBySlug := slugMaps(brands, brandCode, brandName)
	bCode, ok := brandBySlug[r.PathValue("brand")]
	if !ok {
		http.NotFound(w, r)
		return
	}
	bName := nameForCode(brands, bCode, brandCode, brandName)

	models, err := h.q.ListModels(ctx, year, bCode)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	modelSlugByCode, modelBySlug := slugMaps(models, modelCode, modelName)
	mCode, ok := modelBySlug[r.PathValue("model")]
	if !ok {
		http.NotFound(w, r)
		return
	}
	mName := nameForCode(models, mCode, modelCode, modelName)

	cur, found, err := h.q.CurrentPrice(ctx, bCode, mCode, year)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if !found {
		http.NotFound(w, r)
		return
	}
	years, err := h.q.ModelYears(ctx, bCode, mCode)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	writeJSONOrErr(w, vehicleResponse{
		Year:           year,
		Brand:          slugItem{Code: bCode, Name: bName, Slug: brandSlugByCode[bCode]},
		Model:          slugItem{Code: mCode, Name: mName, Slug: modelSlugByCode[mCode]},
		CurrentPrice:   cur.Price,
		PriceValidFrom: cur.ValidFrom,
		PriceValidTo:   cur.ValidTo,
		Years:          years,
	}, nil)
}

// GET /catalog/{year}/urls
func (h *handlers) catalogURLs(w http.ResponseWriter, r *http.Request) {
	year, ok := pathYear(w, r)
	if !ok {
		return
	}
	pairs, err := h.q.YearPairs(r.Context(), year)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Brand slug map from the distinct brands present in pairs.
	seen := map[int]bool{}
	var brands []db.Brand
	modelsByBrand := map[int][]db.Model{}
	for _, p := range pairs {
		if !seen[p.BrandCode] {
			seen[p.BrandCode] = true
			brands = append(brands, db.Brand{Code: p.BrandCode, Name: p.BrandName})
		}
		modelsByBrand[p.BrandCode] = append(modelsByBrand[p.BrandCode], db.Model{Code: p.ModelCode, Name: p.ModelName})
	}
	brandSlugByCode, _ := slugMaps(brands, brandCode, brandName)
	modelSlugByBrand := map[int]map[int]string{}
	for bc, ms := range modelsByBrand {
		sbc, _ := slugMaps(ms, modelCode, modelName)
		modelSlugByBrand[bc] = sbc
	}

	out := make([]urlPair, 0, len(pairs))
	for _, p := range pairs {
		out = append(out, urlPair{
			BrandSlug: brandSlugByCode[p.BrandCode],
			ModelSlug: modelSlugByBrand[p.BrandCode][p.ModelCode],
		})
	}
	writeJSONOrErr(w, out, nil)
}

// nameForCode returns the name of the item with the given code (linear scan;
// the lists are short — one brand-year's brands/models).
func nameForCode[T any](items []T, code int, codeOf func(T) int, nameOf func(T) string) string {
	for _, it := range items {
		if codeOf(it) == code {
			return nameOf(it)
		}
	}
	return ""
}
```

- [ ] **Step 5: Run the catalog tests to verify they pass**

Run: `go test ./internal/api/ -run TestCatalog -v`
Expected: PASS (4 tests).

- [ ] **Step 6: Run the full backend suite (no regressions)**

Run: `go test ./...`
Expected: PASS (existing + new tests).

- [ ] **Step 7: Commit**

```bash
git add internal/api/handlers.go internal/api/catalog.go internal/api/handlers_test.go
git commit -m "feat(backend): add /catalog slug-aware read endpoints"
```

---

### Task 6: Canlı doğrulama (Docker)

**Files:** yok (manuel doğrulama).

- [ ] **Step 1: Rebuild & restart backend**

```bash
docker compose -f /Users/suphero/Projects/suphero/tramerli/docker-compose.yml up -d --build backend
```

- [ ] **Step 2: Doğrula — yıl markaları, araç, urls**

```bash
curl -s http://localhost:8080/catalog/2020 | head -c 300
curl -s "http://localhost:8080/catalog/2020/$(curl -s http://localhost:8080/catalog/2020 | sed -E 's/.*"slug":"([^"]+)".*/\1/' )" | head -c 300
curl -s http://localhost:8080/catalog/2020/urls | head -c 300
```

Expected: ilk çağrı markaları (`code/name/slug`); urls çağrısı `brand_slug/model_slug` çiftleri döner. Geçersiz model 404 verir:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8080/catalog/2020/bmw/zzzdoesnotexist
```

Expected: `404`.

---

## Self-Review

**Spec coverage:**
- Backend katalog uçları (`/catalog/{year}`, `/{brand}`, `/{brand}/{model}`, `/urls`) → B5. ✓
- Slug üretimi (Türkçe) + çakışma kuralı → B1, B2. ✓
- `ModelYears` (cross-year linkler) → B3. ✓
- `YearPairs` (sitemap kaynağı, model_years) → B4. ✓
- "Slug'ı backend sahiplenir; frontend çözmez" → B2/B5 slug response'ta döner. ✓
- Mevcut route'lar değişmez → B5 additive. ✓

**Placeholder scan:** Yok — her adımda gerçek kod/komut var.

**Type consistency:** `slugMaps` imzası B2'de tanımlı, B5'te aynı kullanımda; `db.Pair` B4'te tanımlı, B5 `fakeStore` ve handler'da aynı; `slugItem`/`vehicleResponse`/`urlPair` yalnızca B5'te. `nameForCode` generic, B5 içinde tanımlı ve kullanılıyor. Tutarlı.

**Not (frontend'e taşınan kararlar, Plan 2/2):** non-kanonik slug → 301; geçersiz URL → en yakın geçerli üst sayfaya yönlendirme; ISR/sitemap/JSON-LD/breadcrumb/URL-senkron — hepsi Plan 2'de. Backend katalog uçları kanonik slug'a göre kesin çözüm yapar; non-kanonik biçimleri 404 döner (yönlendirme frontend sorumluluğu).
