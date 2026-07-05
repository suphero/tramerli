-- Araç parkı model yılına göre (TÜİK DF_MOTORLU_KARA_TASIT_MODEL_YIL_V2, yıllık, TR toplam).
-- tramerli-ingest/test-support/schema.sql'e aynalandı.
CREATE TABLE IF NOT EXISTS model_year_stats (
  vehicle_type TEXT NOT NULL,
  model_year   TEXT NOT NULL,   -- "_T" | "1983_" | "1984".."2025"
  period       INTEGER NOT NULL, -- veri yılı (2020..2025)
  value        INTEGER NOT NULL,
  PRIMARY KEY (vehicle_type, model_year, period)
);
