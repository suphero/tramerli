-- Hot catalog queries (listBrands/listYears/yearSummary/brandModelsWithPrice) filter
-- insurance_prices by the latest period AND a year, but the only pre-existing index is
-- on `period` alone — so they scan the ENTIRE latest period (~79k rows) then filter year
-- in memory. This composite index lets them seek straight to the (period, year) rows and
-- read brand_code from the index (covering), cutting reads ~17x on those pages.
CREATE INDEX IF NOT EXISTS idx_ip_period_year_brand
  ON insurance_prices (period, year, brand_code);
