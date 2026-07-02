-- TÜİK devir akışındaki il (NUTS-3 REF_AREA) serileri. TR toplamı vehicle_stats'ta
-- kalır; bu tablo yalnız il satırlarını tutar (şimdilik metric='devir').
CREATE TABLE province_stats (
  metric        TEXT    NOT NULL,
  province_code TEXT    NOT NULL,
  period        INTEGER NOT NULL,
  value         INTEGER NOT NULL,
  PRIMARY KEY (metric, province_code, period)
);
