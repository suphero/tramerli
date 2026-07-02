-- TÜİK aylık taşıt istatistikleri (yeni kayıt / devir / kaydı silinen), taşıt türü
-- kırılımıyla. tramerli-ingest günlük cron'u INSERT OR REPLACE ile yazar (TÜİK
-- revizyonları yansır); frontend /istatistikler sayfaları okur.
-- Kaynak: TÜİK SDMX API (DF_MOTORLU_KARA_TASIT_KAYDI_V1, DF_MOTORLU_KARA_TASIT_DEVRI_YAPILAN_V3).
CREATE TABLE vehicle_stats (
    metric       TEXT    NOT NULL,  -- 'yeni_kayit' | 'devir' | 'kayit_silinen'
    vehicle_type TEXT    NOT NULL,  -- 'toplam' | 'otomobil' | 'minibus' | 'otobus' | 'kamyonet' | 'kamyon' | 'motosiklet' | 'ozel_amacli' | 'traktor'
    period       INTEGER NOT NULL,  -- YYYYMM
    value        INTEGER NOT NULL,
    PRIMARY KEY (metric, vehicle_type, period)
);
