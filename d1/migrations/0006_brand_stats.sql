CREATE TABLE brand_stats (
  metric     TEXT    NOT NULL,   -- şimdilik 'kayit_marka' (otomobil)
  brand_code TEXT    NOT NULL,   -- TÜİK marka kodu ('_T', '_O', '12640'...)
  period     INTEGER NOT NULL,
  value      INTEGER NOT NULL,
  PRIMARY KEY (metric, brand_code, period)
);
