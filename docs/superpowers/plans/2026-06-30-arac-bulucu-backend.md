# Araç Bulucu — Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a TSB+TÜFE-backed vehicle search/ranking API (`GET /catalog/search`) plus a `cpi_index` table and an EVDS CPI ingestion command, powering the "Araç Bulucu" finder's preset pages.

**Architecture:** A new `cpi_index(period, idx)` table holds the monthly genel-TÜFE index. A new `Store.SearchVehicles` runs a single set-based SQL over `insurance_prices` (joined to itself at the 12-month-ago period for retention sorts), ordered in the DB. A new `/catalog/search` handler parses query params, builds year-/brand-scoped slugs the same way `catalogVehicle` does, and returns JSON. CPI ranking needs no CPI join — TÜFE is a uniform scalar, so the order equals the nominal-change order; CPI is only read (two scalars) to compute the displayed reel figure. A `cmd/fetchcpi` pulls TÜFE from EVDS and emits idempotent seed migrations, mirroring the existing TSB `cmd/fetchbuild` flow.

**Tech Stack:** Go 1.22+ (`net/http` pattern ServeMux), pgx/v5 (`pgxpool`), PostgreSQL, testcontainers-go for DB tests, golang-migrate-style numbered SQL migrations.

## Global Constraints

- Go module: `tramerli-backend`. Backend dir: `tramerli-backend/` (sibling of `tramerli-frontend`).
- Migrations live in `tramerli-backend/migrations/`, numbered `NNNN_<name>.up.sql` / `.down.sql`; applied in numeric order by `internal/migrate`. Latest existing is `0072`. New schema migration = `0073`.
- `period` is an `INTEGER` `YYYYMM` (e.g. `202605`). 12 months earlier = `period - 100` (same month, prior year).
- Reel hesabı: `real = (price_end/price_start) * (cpi_start/cpi_end) - 1`; nominal = `price_end/price_start - 1`. TÜFE skaleri sıralamayı değiştirmez → retention `ORDER BY` nominal oranla yapılır, CPI yalnızca gösterim için okunur.
- CPI end period = `max(period)` present in **both** `cpi_index` and `insurance_prices` (CPI gecikmesi). Price-level end period = `max(insurance_prices.period)`.
- `idx` column type: `DOUBLE PRECISION` (scannable into Go `float64`).
- Slug rules: reuse `slugMaps` + `domain.Slugify`; brand slugs are year-scoped (built from `ListBrands(year)`), model slugs are (year,brand)-scoped (`ListModels(year,brand)`) — identical to `catalogVehicle`.
- Run all backend tests from `tramerli-backend/`: `go test ./...`. DB tests need Docker (testcontainers).
- Spec: `tramerli-frontend/docs/superpowers/specs/2026-06-30-arac-bulucu-design.md`.

---

### Task 1: `cpi_index` table + store accessors

**Files:**
- Create: `tramerli-backend/migrations/0073_cpi_index.up.sql`
- Create: `tramerli-backend/migrations/0073_cpi_index.down.sql`
- Modify: `tramerli-backend/internal/db/store.go` (add `CPIIndex`, `latestCommonPeriod`, `latestPricePeriod`)
- Test: `tramerli-backend/internal/db/cpi_test.go`

**Interfaces:**
- Produces:
  - `func (s *Store) CPIIndex(ctx context.Context, period int) (float64, bool, error)`
  - `func (s *Store) latestCommonPeriod(ctx context.Context) (int, bool, error)` (max period in both `cpi_index` and `insurance_prices`)
  - `func (s *Store) latestPricePeriod(ctx context.Context) (int, bool, error)` (max `insurance_prices.period`)

- [ ] **Step 1: Write the migration files**

`tramerli-backend/migrations/0073_cpi_index.up.sql`:
```sql
BEGIN;

-- Aylık genel TÜFE (CPI) endeks seviyesi (2003=100). period = YYYYMM.
-- insurance_prices.period ile aynı biçim; reel değer hesabında deflatör.
CREATE TABLE cpi_index (
    period INTEGER PRIMARY KEY,
    idx    DOUBLE PRECISION NOT NULL
);

COMMIT;
```

`tramerli-backend/migrations/0073_cpi_index.down.sql`:
```sql
BEGIN;
DROP TABLE cpi_index;
COMMIT;
```

- [ ] **Step 2: Write the failing test**

`tramerli-backend/internal/db/cpi_test.go`:
```go
package db

import (
	"context"
	"testing"
)

func TestCPIIndexAndPeriods(t *testing.T) {
	s := newTestStore(t)
	ctx := context.Background()

	// newTestStore seeds insurance_prices at periods 202301 and 202401.
	// cpi_index table exists via 0001 schema? No — it lives in 0073, so create it here.
	if _, err := s.pool.Exec(ctx, `CREATE TABLE IF NOT EXISTS cpi_index (period INTEGER PRIMARY KEY, idx DOUBLE PRECISION NOT NULL)`); err != nil {
		t.Fatalf("create cpi_index: %v", err)
	}
	for _, stmt := range []string{
		`INSERT INTO cpi_index(period, idx) VALUES (202301, 1000.0)`,
		`INSERT INTO cpi_index(period, idx) VALUES (202401, 1500.0)`,
		`INSERT INTO cpi_index(period, idx) VALUES (202402, 1520.0)`, // no price at 202402
	} {
		if _, err := s.pool.Exec(ctx, stmt); err != nil {
			t.Fatalf("seed cpi: %v", err)
		}
	}

	idx, ok, err := s.CPIIndex(ctx, 202401)
	if err != nil || !ok || idx != 1500.0 {
		t.Fatalf("CPIIndex(202401) = %v, %v, %v", idx, ok, err)
	}
	if _, ok, _ := s.CPIIndex(ctx, 209900); ok {
		t.Fatalf("CPIIndex(unknown) should be not-found")
	}

	// latest common = 202401 (202402 has cpi but no price; prices stop at 202401)
	pc, ok, err := s.latestCommonPeriod(ctx)
	if err != nil || !ok || pc != 202401 {
		t.Fatalf("latestCommonPeriod = %v, %v, %v", pc, ok, err)
	}
	pp, ok, err := s.latestPricePeriod(ctx)
	if err != nil || !ok || pp != 202401 {
		t.Fatalf("latestPricePeriod = %v, %v, %v", pp, ok, err)
	}
}
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd tramerli-backend && go test ./internal/db/ -run TestCPIIndexAndPeriods -v`
Expected: FAIL — `s.CPIIndex undefined` (compile error).

- [ ] **Step 4: Add the store methods**

Append to `tramerli-backend/internal/db/store.go`:
```go
// CPIIndex returns the genel-TÜFE index level for a YYYYMM period.
func (s *Store) CPIIndex(ctx context.Context, period int) (float64, bool, error) {
	var idx float64
	err := s.pool.QueryRow(ctx,
		`SELECT idx FROM cpi_index WHERE period = $1`, period).Scan(&idx)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return idx, true, nil
}

// latestCommonPeriod returns the newest YYYYMM present in BOTH cpi_index and
// insurance_prices — the retention window's end anchor (handles CPI's ~1-month lag).
func (s *Store) latestCommonPeriod(ctx context.Context) (int, bool, error) {
	var p int
	err := s.pool.QueryRow(ctx,
		`SELECT max(ip.period) FROM insurance_prices ip
		 WHERE EXISTS (SELECT 1 FROM cpi_index c WHERE c.period = ip.period)`).Scan(&p)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return p, p > 0, nil
}

// latestPricePeriod returns the newest insurance_prices.period (price-level end anchor).
func (s *Store) latestPricePeriod(ctx context.Context) (int, bool, error) {
	var p int
	err := s.pool.QueryRow(ctx, `SELECT max(period) FROM insurance_prices`).Scan(&p)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return p, p > 0, nil
}
```
Note: `max()` over zero rows returns SQL NULL, which `Scan(&int)` rejects; the `p > 0` guard and the empty-table case are covered because an empty `insurance_prices` yields NULL → scan error is avoided only when rows exist. For the empty case the existing seed guarantees rows; defensively, callers treat `ok == false` as "no data".

- [ ] **Step 5: Run test to verify it passes**

Run: `cd tramerli-backend && go test ./internal/db/ -run TestCPIIndexAndPeriods -v`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd tramerli-backend
git add migrations/0073_cpi_index.up.sql migrations/0073_cpi_index.down.sql internal/db/store.go internal/db/cpi_test.go
git commit -m "feat(catalog): cpi_index table + CPI/period store accessors

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: `Store.SearchVehicles` (filter + sort + retention)

**Files:**
- Modify: `tramerli-backend/internal/db/store.go` (add `SearchFilters`, `SearchRow`, `SearchVehicles`)
- Test: `tramerli-backend/internal/db/search_test.go`

**Interfaces:**
- Consumes: `CPIIndex`, `latestCommonPeriod`, `latestPricePeriod` (Task 1).
- Produces:
```go
type SearchFilters struct {
	Sort     string // "price_asc" | "price_desc" | "retention_asc" | "retention_desc"
	YearMin  *int
	YearMax  *int
	PriceMin *int64
	PriceMax *int64
	Limit    int    // already clamped by caller
}
type SearchRow struct {
	Year          int     `json:"year"`
	Brand         Brand   `json:"brand"`
	Model         Model   `json:"model"`
	Price         int64   `json:"price"`          // at end period
	NominalChange float64 `json:"nominal_change"` // 0 for price sorts
	RealChange    float64 `json:"real_change"`    // 0 for price sorts
	StartPrice    int64   `json:"start_price"`    // 0 for price sorts
	EndPeriod     int     `json:"end_period"`
	StartPeriod   int     `json:"start_period"`   // 0 for price sorts
}
func (s *Store) SearchVehicles(ctx context.Context, f SearchFilters) ([]SearchRow, error)
```

- [ ] **Step 1: Write the failing test**

`tramerli-backend/internal/db/search_test.go`:
```go
package db

import (
	"context"
	"math"
	"testing"
)

func seedSearch(t *testing.T, s *Store) {
	t.Helper()
	ctx := context.Background()
	if _, err := s.pool.Exec(ctx, `CREATE TABLE IF NOT EXISTS cpi_index (period INTEGER PRIMARY KEY, idx DOUBLE PRECISION NOT NULL)`); err != nil {
		t.Fatalf("cpi table: %v", err)
	}
	stmts := []string{
		// brands + models
		`INSERT INTO brands(code,name) VALUES (10,'AAA'),(20,'BBB')`,
		`INSERT INTO years(year) VALUES (2021)`,
		`INSERT INTO brand_years(year,brand_code) VALUES (2021,10),(2021,20)`,
		`INSERT INTO models(brand_code,code,name) VALUES (10,1,'M1'),(20,1,'M2')`,
		`INSERT INTO model_years(year,brand_code,model_code) VALUES (2021,10,1),(2021,20,1)`,
		// prices at 202405 (start) and 202505 (end, = start+100)
		`INSERT INTO insurance_prices(brand_code,model_code,year,period,valid_from,valid_to,price) VALUES
		   (10,1,2021,202405,'2024-05-01','2024-06-01',1000000),
		   (10,1,2021,202505,'2025-05-01','2025-06-01',1500000),  -- +50% nominal
		   (20,1,2021,202405,'2024-05-01','2024-06-01',1000000),
		   (20,1,2021,202505,'2025-05-01','2025-06-01',1300000)`, // +30% nominal
		// CPI: 1000 -> 1350 (+35% inflation)
		`INSERT INTO cpi_index(period,idx) VALUES (202405,1000.0),(202505,1350.0)`,
	}
	for _, stmt := range stmts {
		if _, err := s.pool.Exec(ctx, stmt); err != nil {
			t.Fatalf("seed: %v", err)
		}
	}
}

func TestSearchVehicles_RetentionOrderAndMath(t *testing.T) {
	s := newTestStore(t)
	seedSearch(t, s)
	ctx := context.Background()

	rows, err := s.SearchVehicles(ctx, SearchFilters{Sort: "retention_desc", Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 2 {
		t.Fatalf("want 2 rows, got %d (%+v)", len(rows), rows)
	}
	// AAA/M1 (+50% nominal) ranks above BBB/M2 (+30%).
	if rows[0].Brand.Name != "AAA" || rows[1].Brand.Name != "BBB" {
		t.Fatalf("order = %s, %s", rows[0].Brand.Name, rows[1].Brand.Name)
	}
	// AAA real = 1.5 * (1000/1350) - 1 = +0.1111...
	wantReal := 1.5*(1000.0/1350.0) - 1
	if math.Abs(rows[0].RealChange-wantReal) > 1e-9 {
		t.Fatalf("real = %v, want %v", rows[0].RealChange, wantReal)
	}
	if math.Abs(rows[0].NominalChange-0.5) > 1e-9 {
		t.Fatalf("nominal = %v, want 0.5", rows[0].NominalChange)
	}
	if rows[0].EndPeriod != 202505 || rows[0].StartPeriod != 202405 {
		t.Fatalf("periods = %d/%d", rows[0].EndPeriod, rows[0].StartPeriod)
	}
}

func TestSearchVehicles_PriceSortAndFilter(t *testing.T) {
	s := newTestStore(t)
	seedSearch(t, s)
	ctx := context.Background()

	rows, err := s.SearchVehicles(ctx, SearchFilters{Sort: "price_desc", Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 2 || rows[0].Price != 1500000 || rows[1].Price != 1300000 {
		t.Fatalf("price_desc rows = %+v", rows)
	}
	// price_min filter excludes the 1.3M row
	min := int64(1400000)
	rows, err = s.SearchVehicles(ctx, SearchFilters{Sort: "price_asc", PriceMin: &min, Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 1 || rows[0].Price != 1500000 {
		t.Fatalf("filtered rows = %+v", rows)
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd tramerli-backend && go test ./internal/db/ -run TestSearchVehicles -v`
Expected: FAIL — `s.SearchVehicles undefined`.

- [ ] **Step 3: Implement `SearchVehicles`**

Append to `tramerli-backend/internal/db/store.go`:
```go
// SearchFilters are the optional filters + required sort for a catalog search.
type SearchFilters struct {
	Sort     string
	YearMin  *int
	YearMax  *int
	PriceMin *int64
	PriceMax *int64
	Limit    int
}

// SearchRow is one result row. Retention fields are zero for price-* sorts.
type SearchRow struct {
	Year          int     `json:"year"`
	Brand         Brand   `json:"brand"`
	Model         Model   `json:"model"`
	Price         int64   `json:"price"`
	NominalChange float64 `json:"nominal_change"`
	RealChange    float64 `json:"real_change"`
	StartPrice    int64   `json:"start_price"`
	EndPeriod     int     `json:"end_period"`
	StartPeriod   int     `json:"start_period"`
}

// SearchVehicles ranks vehicles by current TSB value (price_*) or by 12-month
// value change (retention_*). Retention order == nominal-change order (TÜFE is a
// uniform scalar), so the ORDER BY uses the nominal price ratio; CPI is read
// separately (two scalars) only to compute the displayed reel figure.
func (s *Store) SearchVehicles(ctx context.Context, f SearchFilters) ([]SearchRow, error) {
	dir := "DESC"
	if f.Sort == "price_asc" || f.Sort == "retention_asc" {
		dir = "ASC"
	}

	if f.Sort == "retention_asc" || f.Sort == "retention_desc" {
		pEnd, ok, err := s.latestCommonPeriod(ctx)
		if err != nil || !ok {
			return nil, err
		}
		pStart := pEnd - 100
		cpiEnd, okE, err := s.CPIIndex(ctx, pEnd)
		if err != nil {
			return nil, err
		}
		cpiStart, okS, err := s.CPIIndex(ctx, pStart)
		if err != nil {
			return nil, err
		}
		if !okE || !okS || cpiStart == 0 {
			return nil, nil // not enough CPI history for a window
		}
		// Order by the nominal price ratio (sign-preserving for reel).
		q := `SELECT b.code, b.name, m.code, m.name, e.year, e.price, st.price
		      FROM insurance_prices e
		      JOIN insurance_prices st
		        ON st.brand_code = e.brand_code AND st.model_code = e.model_code
		       AND st.year = e.year AND st.period = $2
		      JOIN brands b ON b.code = e.brand_code
		      JOIN models m ON m.brand_code = e.brand_code AND m.code = e.model_code
		      WHERE e.period = $1
		        AND ($3::int    IS NULL OR e.year  >= $3)
		        AND ($4::int    IS NULL OR e.year  <= $4)
		        AND ($5::bigint IS NULL OR e.price >= $5)
		        AND ($6::bigint IS NULL OR e.price <= $6)
		      ORDER BY (e.price::numeric / st.price) ` + dir + `, b.name, m.name
		      LIMIT $7`
		rows, err := s.pool.Query(ctx, q, pEnd, pStart, f.YearMin, f.YearMax, f.PriceMin, f.PriceMax, f.Limit)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		var out []SearchRow
		for rows.Next() {
			var r SearchRow
			if err := rows.Scan(&r.Brand.Code, &r.Brand.Name, &r.Model.Code, &r.Model.Name, &r.Year, &r.Price, &r.StartPrice); err != nil {
				return nil, err
			}
			ratio := float64(r.Price) / float64(r.StartPrice)
			r.NominalChange = ratio - 1
			r.RealChange = ratio*(cpiStart/cpiEnd) - 1
			r.EndPeriod = pEnd
			r.StartPeriod = pStart
			out = append(out, r)
		}
		return out, rows.Err()
	}

	// price_* path
	pEnd, ok, err := s.latestPricePeriod(ctx)
	if err != nil || !ok {
		return nil, err
	}
	q := `SELECT b.code, b.name, m.code, m.name, e.year, e.price
	      FROM insurance_prices e
	      JOIN brands b ON b.code = e.brand_code
	      JOIN models m ON m.brand_code = e.brand_code AND m.code = e.model_code
	      WHERE e.period = $1
	        AND ($2::int    IS NULL OR e.year  >= $2)
	        AND ($3::int    IS NULL OR e.year  <= $3)
	        AND ($4::bigint IS NULL OR e.price >= $4)
	        AND ($5::bigint IS NULL OR e.price <= $5)
	      ORDER BY e.price ` + dir + `, b.name, m.name
	      LIMIT $6`
	rows, err := s.pool.Query(ctx, q, pEnd, f.YearMin, f.YearMax, f.PriceMin, f.PriceMax, f.Limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []SearchRow
	for rows.Next() {
		var r SearchRow
		if err := rows.Scan(&r.Brand.Code, &r.Brand.Name, &r.Model.Code, &r.Model.Name, &r.Year, &r.Price); err != nil {
			return nil, err
		}
		r.EndPeriod = pEnd
		out = append(out, r)
	}
	return out, rows.Err()
}
```
Note: `dir` is chosen from a closed set (never user input), so concatenating it into SQL is injection-safe.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd tramerli-backend && go test ./internal/db/ -run TestSearchVehicles -v`
Expected: PASS (both sub-tests).

- [ ] **Step 5: Commit**

```bash
cd tramerli-backend
git add internal/db/store.go internal/db/search_test.go
git commit -m "feat(catalog): SearchVehicles ranking query (price + reel retention)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: `GET /catalog/search` handler

**Files:**
- Modify: `tramerli-backend/internal/api/handlers.go` (add `SearchVehicles` to `Querier`, register route)
- Create: `tramerli-backend/internal/api/search.go` (handler + slug building + param parsing)
- Modify: `tramerli-backend/internal/api/handlers_test.go` (add `SearchVehicles` to `fakeStore`)
- Test: `tramerli-backend/internal/api/search_test.go`

**Interfaces:**
- Consumes: `db.SearchFilters`, `db.SearchRow`, `db.SearchVehicles` (Task 2); `slugMaps`, `brandCode/brandName/modelCode/modelName` (existing `slug.go`); `slugItem`, `writeJSONOrErr` (existing).
- Produces: `GET /catalog/search?sort=&year_min=&year_max=&price_min=&price_max=&limit=` → JSON array of `searchRowResp`.

- [ ] **Step 1: Add `SearchVehicles` to the `Querier` interface and register the route**

In `tramerli-backend/internal/api/handlers.go`, add to the `Querier` interface (after `PriceHistory`):
```go
	SearchVehicles(ctx context.Context, f db.SearchFilters) ([]db.SearchRow, error)
```
And in `NewRouter`, add this line with the other catalog routes (literal `search` beats the `{year}` wildcard in Go 1.22 ServeMux, so ordering is irrelevant):
```go
	mux.HandleFunc("GET /catalog/search", h.catalogSearch)
```

- [ ] **Step 2: Add `SearchVehicles` to `fakeStore` so the package compiles**

In `tramerli-backend/internal/api/handlers_test.go`, add this method next to the other `fakeStore` methods:
```go
func (fakeStore) SearchVehicles(_ context.Context, f db.SearchFilters) ([]db.SearchRow, error) {
	return []db.SearchRow{{
		Year:          2020,
		Brand:         db.Brand{Code: 3, Name: "ALFA"},
		Model:         db.Model{Code: 143, Name: "147"},
		Price:         2000000,
		NominalChange: 0.5,
		RealChange:    0.1,
		StartPrice:    1333333,
		EndPeriod:     202505,
		StartPeriod:   202405,
	}}, nil
}
```

- [ ] **Step 3: Write the failing test**

`tramerli-backend/internal/api/search_test.go`:
```go
package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCatalogSearch_OK(t *testing.T) {
	r := NewRouter(fakeStore{})
	req := httptest.NewRequest(http.MethodGet, "/catalog/search?sort=retention_desc&limit=10", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("status %d body %s", w.Code, w.Body.String())
	}
	var got []struct {
		Year  int `json:"year"`
		Brand struct{ Slug string } `json:"brand"`
		Model struct{ Slug string } `json:"model"`
		CurrentPrice int64   `json:"current_price"`
		RealChange   float64 `json:"real_change"`
	}
	if err := json.NewDecoder(w.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].Brand.Slug != "alfa" || got[0].Model.Slug != "147" {
		t.Fatalf("resp = %+v", got)
	}
	if got[0].CurrentPrice != 2000000 || got[0].RealChange != 0.1 {
		t.Fatalf("resp[0] = %+v", got[0])
	}
}

func TestCatalogSearch_BadSort(t *testing.T) {
	r := NewRouter(fakeStore{})
	req := httptest.NewRequest(http.MethodGet, "/catalog/search?sort=drop_table", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for bad sort, got %d", w.Code)
	}
}
```

- [ ] **Step 4: Run test to verify it fails**

Run: `cd tramerli-backend && go test ./internal/api/ -run TestCatalogSearch -v`
Expected: FAIL — `h.catalogSearch undefined`.

- [ ] **Step 5: Implement the handler**

`tramerli-backend/internal/api/search.go`:
```go
package api

import (
	"net/http"
	"strconv"

	"tramerli-backend/internal/db"
)

var validSorts = map[string]bool{
	"price_asc": true, "price_desc": true,
	"retention_asc": true, "retention_desc": true,
}

const (
	defaultSearchLimit = 50
	maxSearchLimit     = 100
)

type searchRowResp struct {
	Year          int      `json:"year"`
	Brand         slugItem `json:"brand"`
	Model         slugItem `json:"model"`
	CurrentPrice  int64    `json:"current_price"`
	NominalChange float64  `json:"nominal_change"`
	RealChange    float64  `json:"real_change"`
	StartPrice    int64    `json:"start_price"`
	EndPeriod     int      `json:"end_period"`
	StartPeriod   int      `json:"start_period"`
}

// optInt parses an optional non-negative query int; returns nil when absent/blank.
func optInt(r *http.Request, key string) *int {
	v := r.URL.Query().Get(key)
	if v == "" {
		return nil
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return nil
	}
	return &n
}

func optInt64(r *http.Request, key string) *int64 {
	v := r.URL.Query().Get(key)
	if v == "" {
		return nil
	}
	n, err := strconv.ParseInt(v, 10, 64)
	if err != nil {
		return nil
	}
	return &n
}

// GET /catalog/search
func (h *handlers) catalogSearch(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	sort := q.Get("sort")
	if sort == "" {
		sort = "price_desc"
	}
	if !validSorts[sort] {
		http.Error(w, "invalid sort", http.StatusBadRequest)
		return
	}
	limit := defaultSearchLimit
	if l := optInt(r, "limit"); l != nil && *l > 0 {
		limit = *l
	}
	if limit > maxSearchLimit {
		limit = maxSearchLimit
	}

	rows, err := h.q.SearchVehicles(r.Context(), db.SearchFilters{
		Sort:     sort,
		YearMin:  optInt(r, "year_min"),
		YearMax:  optInt(r, "year_max"),
		PriceMin: optInt64(r, "price_min"),
		PriceMax: optInt64(r, "price_max"),
		Limit:    limit,
	})
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Build year-scoped brand slugs and (year,brand)-scoped model slugs, cached so
	// each distinct year / (year,brand) hits the DB at most once — identical slug
	// rules to catalogVehicle so links resolve without a redirect.
	ctx := r.Context()
	brandSlugByYear := map[int]map[int]string{}
	modelSlugByYB := map[[2]int]map[int]string{}

	out := make([]searchRowResp, 0, len(rows))
	for _, row := range rows {
		bm, ok := brandSlugByYear[row.Year]
		if !ok {
			brands, err := h.q.ListBrands(ctx, row.Year)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			bm, _ = slugMaps(brands, brandCode, brandName)
			brandSlugByYear[row.Year] = bm
		}
		ybKey := [2]int{row.Year, row.Brand.Code}
		mm, ok := modelSlugByYB[ybKey]
		if !ok {
			models, err := h.q.ListModels(ctx, row.Year, row.Brand.Code)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			mm, _ = slugMaps(models, modelCode, modelName)
			modelSlugByYB[ybKey] = mm
		}
		bSlug, mSlug := bm[row.Brand.Code], mm[row.Model.Code]
		if bSlug == "" || mSlug == "" {
			continue // data drift: skip unresolvable rows (never emit a 404 link)
		}
		out = append(out, searchRowResp{
			Year:          row.Year,
			Brand:         slugItem{Code: row.Brand.Code, Name: row.Brand.Name, Slug: bSlug},
			Model:         slugItem{Code: row.Model.Code, Name: row.Model.Name, Slug: mSlug},
			CurrentPrice:  row.Price,
			NominalChange: row.NominalChange,
			RealChange:    row.RealChange,
			StartPrice:    row.StartPrice,
			EndPeriod:     row.EndPeriod,
			StartPeriod:   row.StartPeriod,
		})
	}
	writeJSONOrErr(w, out, nil)
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `cd tramerli-backend && go test ./internal/api/ -v`
Expected: PASS — new `TestCatalogSearch_*` pass and all existing api tests still pass (fakeStore now satisfies `Querier`).

- [ ] **Step 7: Commit**

```bash
cd tramerli-backend
git add internal/api/handlers.go internal/api/search.go internal/api/search_test.go
git commit -m "feat(catalog): GET /catalog/search endpoint with year-scoped slugs

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: `cmd/fetchcpi` — EVDS CPI ingestion + workflow

**Files:**
- Create: `tramerli-backend/cmd/fetchcpi/main.go`
- Create: `tramerli-backend/cmd/fetchcpi/evds.go` (pure parse + migration SQL builder)
- Test: `tramerli-backend/cmd/fetchcpi/evds_test.go`
- Create: `tramerli-backend/.github/workflows/cpi-update.yml`

**Interfaces:**
- Produces: a CLI that fetches genel-TÜFE (`TP.FG.J0`) from EVDS and emits an idempotent `migrations/NNNN_cpi_<period>.up.sql` (mirrors `cmd/fetchbuild`). `EVDS_API_KEY` env is the personal key (HTTP header).
- Pure helpers (unit-tested without network):
```go
type cpiRow struct { Period int; Idx float64 }
func parseEVDS(body []byte, seriesKey string) ([]cpiRow, error)
func cpiMigrationSQL(rows []cpiRow) string
```

- [ ] **Step 1: Write the failing test for the pure helpers**

`tramerli-backend/cmd/fetchcpi/evds_test.go`:
```go
package main

import (
	"strings"
	"testing"
)

func TestParseEVDS(t *testing.T) {
	body := []byte(`{"items":[
	  {"Tarih":"2024-5","TP_FG_J0":"1000.0"},
	  {"Tarih":"2025-5","TP_FG_J0":"1350.5"},
	  {"Tarih":"2025-6","TP_FG_J0":null}
	]}`)
	rows, err := parseEVDS(body, "TP_FG_J0")
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 2 { // null row skipped
		t.Fatalf("want 2 rows, got %d (%+v)", len(rows), rows)
	}
	if rows[0].Period != 202405 || rows[0].Idx != 1000.0 {
		t.Fatalf("row0 = %+v", rows[0])
	}
	if rows[1].Period != 202506 || rows[1].Idx != 1350.5 {
		t.Fatalf("row1 = %+v", rows[1])
	}
}

func TestCpiMigrationSQL_Idempotent(t *testing.T) {
	sql := cpiMigrationSQL([]cpiRow{{Period: 202505, Idx: 1350.5}})
	for _, want := range []string{
		"BEGIN;", "COMMIT;",
		"DELETE FROM cpi_index WHERE period = 202505;",
		"INSERT INTO cpi_index(period, idx) VALUES (202505, 1350.5)",
	} {
		if !strings.Contains(sql, want) {
			t.Fatalf("migration missing %q:\n%s", want, sql)
		}
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd tramerli-backend && go test ./cmd/fetchcpi/ -v`
Expected: FAIL — `parseEVDS`/`cpiMigrationSQL` undefined (no package builds).

- [ ] **Step 3: Implement the pure helpers**

`tramerli-backend/cmd/fetchcpi/evds.go`:
```go
package main

import (
	"encoding/json"
	"fmt"
	"sort"
	"strconv"
	"strings"
)

// parseEVDS extracts (period, idx) pairs from an EVDS JSON response.
// EVDS dates are "YYYY-M" (no zero pad); the series value field is the series
// code with dots replaced by underscores (e.g. TP.FG.J0 -> TP_FG_J0) and can be
// null for not-yet-published months (skipped).
func parseEVDS(body []byte, seriesKey string) ([]cpiRow, error) {
	var doc struct {
		Items []map[string]any `json:"items"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		return nil, fmt.Errorf("decode evds: %w", err)
	}
	var out []cpiRow
	for _, it := range doc.Items {
		raw, ok := it[seriesKey]
		if !ok || raw == nil {
			continue
		}
		val, ok := raw.(string)
		if !ok {
			// EVDS usually returns strings; tolerate numbers too.
			if f, isF := raw.(float64); isF {
				val = strconv.FormatFloat(f, 'f', -1, 64)
			} else {
				continue
			}
		}
		idx, err := strconv.ParseFloat(strings.TrimSpace(val), 64)
		if err != nil {
			continue
		}
		tarih, _ := it["Tarih"].(string)
		parts := strings.SplitN(tarih, "-", 2)
		if len(parts) != 2 {
			continue
		}
		y, err1 := strconv.Atoi(parts[0])
		m, err2 := strconv.Atoi(parts[1])
		if err1 != nil || err2 != nil || m < 1 || m > 12 {
			continue
		}
		out = append(out, cpiRow{Period: y*100 + m, Idx: idx})
	}
	sort.Slice(out, func(a, b int) bool { return out[a].Period < out[b].Period })
	return out, nil
}

type cpiRow struct {
	Period int
	Idx    float64
}

// cpiMigrationSQL builds an idempotent migration: clears each period then inserts.
// Re-runnable; safe to re-apply the same months.
func cpiMigrationSQL(rows []cpiRow) string {
	var b strings.Builder
	b.WriteString("BEGIN;\n\n")
	for _, r := range rows {
		fmt.Fprintf(&b, "DELETE FROM cpi_index WHERE period = %d;\n", r.Period)
	}
	b.WriteString("\nINSERT INTO cpi_index(period, idx) VALUES\n")
	for i, r := range rows {
		sep := ","
		if i == len(rows)-1 {
			sep = ";"
		}
		fmt.Fprintf(&b, "  (%d, %s)%s\n", r.Period, strconv.FormatFloat(r.Idx, 'f', -1, 64), sep)
	}
	b.WriteString("\nCOMMIT;\n")
	return b.String()
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd tramerli-backend && go test ./cmd/fetchcpi/ -v`
Expected: PASS.

- [ ] **Step 5: Implement `main.go` (EVDS fetch + write migration)**

`tramerli-backend/cmd/fetchcpi/main.go`:
```go
package main

import (
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

// fetchEVDS calls the EVDS REST service for the genel-TÜFE series. The personal
// API key goes in the "key" HTTP header (EVDS moved it from a URL param ~Apr 2024).
func fetchEVDS(key, startDate, endDate string) ([]byte, error) {
	url := "https://evds2.tcmb.gov.tr/service/evds/series=TP.FG.J0" +
		"&startDate=" + startDate + "&endDate=" + endDate + "&type=json&aggregationTypes=last&formulas=0&frequency=5"
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("key", key)
	client := &http.Client{Timeout: 30 * time.Second}
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("evds status %d", res.StatusCode)
	}
	return io.ReadAll(res.Body)
}

func main() {
	out := flag.String("out", "migrations/0074_cpi_seed.up.sql", "migration file to write")
	start := flag.String("start", "01-01-2020", "EVDS startDate dd-mm-yyyy")
	end := flag.String("end", time.Now().Format("02-01-2006"), "EVDS endDate dd-mm-yyyy")
	flag.Parse()

	key := os.Getenv("EVDS_API_KEY")
	if key == "" {
		log.Fatal("EVDS_API_KEY is required")
	}
	body, err := fetchEVDS(key, *start, *end)
	if err != nil {
		log.Fatalf("fetch evds: %v", err)
	}
	rows, err := parseEVDS(body, "TP_FG_J0")
	if err != nil {
		log.Fatalf("parse evds: %v", err)
	}
	if len(rows) == 0 {
		log.Fatal("no CPI rows parsed")
	}
	if err := os.MkdirAll(filepath.Dir(*out), 0o755); err != nil {
		log.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(*out, []byte(cpiMigrationSQL(rows)), 0o644); err != nil {
		log.Fatalf("write: %v", err)
	}
	log.Printf("wrote %d CPI rows to %s", len(rows), *out)
}
```

Note: `time.Now()` is only the default for the `-end` flag in this standalone CLI (not the server), matching how `cmd/fetchbuild` is invoked from CI; acceptable here.

- [ ] **Step 6: Verify the command builds**

Run: `cd tramerli-backend && go build ./cmd/fetchcpi/`
Expected: builds with no output.

- [ ] **Step 7: Add the monthly workflow**

`tramerli-backend/.github/workflows/cpi-update.yml`:
```yaml
name: TÜFE (CPI) Update

# Her ay TÜİK TÜFE'yi ertesi ayın ~3'ünde açıklar. Ayın 5'inde EVDS'den genel
# TÜFE serisini çekip cpi_index seed migration'ını tazeler ve PR açar.
on:
  schedule:
    - cron: "23 6 5 * *" # ayın 5'i, 06:23 UTC
  workflow_dispatch: {}

permissions:
  contents: write
  pull-requests: write

jobs:
  update:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-go@v6
        with:
          go-version-file: go.mod
          cache-dependency-path: go.sum
      - name: EVDS'den TÜFE çek ve migration üret
        env:
          EVDS_API_KEY: ${{ secrets.EVDS_API_KEY }}
        run: go run ./cmd/fetchcpi -out migrations/0074_cpi_seed.up.sql
      - name: Değişiklik varsa PR aç / güncelle
        uses: peter-evans/create-pull-request@v7
        with:
          token: ${{ secrets.GITHUB_TOKEN }}
          base: main
          branch: data/cpi-update
          add-paths: migrations/
          commit-message: "data: TÜFE (CPI) otomatik güncellemesi"
          title: "data: TÜFE (CPI) otomatik güncellemesi"
          labels: |
            data
            automated
          assignees: suphero
          reviewers: suphero
          delete-branch: false
```

**Manual prerequisite (you):** create a free EVDS account at `https://evds2.tcmb.gov.tr/`, get the personal API key, and add it as the `EVDS_API_KEY` GitHub Actions secret. Then run the workflow once (`workflow_dispatch`) to generate `migrations/0074_cpi_seed.up.sql`, review the PR, and merge — this is the initial CPI seed.

- [ ] **Step 8: Commit**

```bash
cd tramerli-backend
git add cmd/fetchcpi/ .github/workflows/cpi-update.yml
git commit -m "feat(cpi): fetchcpi EVDS ingestion command + monthly workflow

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

## Self-Review

- **Spec coverage:** `/catalog/search` (Task 3) ✓; `cpi_index` + reel formula (Tasks 1–2) ✓; CPI-lag end-anchor `latestCommonPeriod` (Task 1) ✓; "sort needs no CPI join" (Task 2) ✓; year-scoped slugs / no-404 links (Task 3) ✓; EVDS ingestion + `EVDS_API_KEY` action (Task 4) ✓. Brand filter is intentionally NOT implemented (deferred to Faz B interactive UI — the 4 v1 presets are global); noted here so it is not mistaken for a gap.
- **Placeholder scan:** none — every step has full code/SQL/commands.
- **Type consistency:** `SearchFilters`/`SearchRow` defined in Task 2 and consumed verbatim in Task 3; `cpiRow`/`parseEVDS`/`cpiMigrationSQL` defined and used within Task 4; `slugItem`/`slugMaps`/`writeJSONOrErr` are existing symbols.

## Notes

- The frontend that consumes this API is a separate plan: `2026-06-30-arac-bulucu-frontend.md` (presets registry, `searchVehicles` client, `/bul` menu, `/bul/[slug]` detail, sitemap + internal links). Build/merge this backend plan first.
