-- Dönem-kesiti taramaları (yaş self-join'i + retention preset'i) için covering index:
-- e-tarafı (period dilimi) heap-lookup'sız index-only olur. Ölçüm: plan 2 Task 1 raporu.
CREATE INDEX idx_ip_period_covering
  ON insurance_prices (period, brand_code, model_code, year, price);
