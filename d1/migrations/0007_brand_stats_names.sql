-- v1.1 revizyonu (spec 2026-07-03-marka-kayit-design.md "v1.1 Revizyonu" madde 1):
-- brand_stats yeniden-üretilebilir bir önbellek tablosu (ingest tek kaynaktan yeniden
-- doldurabilir) — DROP + CREATE burada güvenli, veri kaybı riski yok (spec kararı).
-- Adlar artık veriden gelir (brand_name NOT NULL, PK'nın parçası); brand_code bilgi
-- amaçlı, NULL olabilir.
DROP TABLE brand_stats;

CREATE TABLE brand_stats (
  metric     TEXT    NOT NULL,   -- şimdilik 'kayit_marka' (otomobil)
  brand_name TEXT    NOT NULL,   -- TÜİK MARKA boyutu ham adı (örn. 'BMW', 'Toplam', 'Diğer')
  brand_code TEXT,                -- TÜİK marka kodu ('_T', '_O', '12640'...) — bilgi amaçlı
  period     INTEGER NOT NULL,
  value      INTEGER NOT NULL,
  PRIMARY KEY (metric, brand_name, period)
);
