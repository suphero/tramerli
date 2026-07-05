-- USD/TRY aylık ortalama (TCMB EVDS). cpi_index ikizi; reel-değer USD merceği + leaf ₺/$ grafiği.
CREATE TABLE fx_index (
    period INTEGER PRIMARY KEY,   -- YYYYMM
    usd    REAL NOT NULL          -- aylık ortalama USD/TRY
);
