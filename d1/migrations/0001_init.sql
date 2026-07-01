-- Tramerli D1 schema. Mirrors tramerli-backend Postgres (0001_init + the later
-- cpi_index and idx_insurance_prices_period migrations), folded into one file
-- since D1 starts empty. SQLite dialect: INTEGER for BIGINT, REAL for DOUBLE
-- PRECISION, TEXT (YYYY-MM-DD) for DATE, AUTOINCREMENT for SERIAL.

CREATE TABLE years (
    year INTEGER PRIMARY KEY
);

CREATE TABLE brands (
    code INTEGER PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE brand_years (
    year       INTEGER NOT NULL,
    brand_code INTEGER NOT NULL,
    PRIMARY KEY (year, brand_code)
);

CREATE TABLE models (
    brand_code INTEGER NOT NULL,
    code       INTEGER NOT NULL,
    name       TEXT NOT NULL,
    PRIMARY KEY (brand_code, code)
);
CREATE INDEX idx_models_brand ON models (brand_code);

CREATE TABLE model_years (
    year       INTEGER NOT NULL,
    brand_code INTEGER NOT NULL,
    model_code INTEGER NOT NULL,
    PRIMARY KEY (year, brand_code, model_code)
);

CREATE TABLE insurance_prices (
    brand_code INTEGER NOT NULL,
    model_code INTEGER NOT NULL,
    year       INTEGER NOT NULL,
    period     INTEGER NOT NULL,
    valid_from TEXT NOT NULL,
    valid_to   TEXT NOT NULL,
    price      INTEGER NOT NULL,
    PRIMARY KEY (brand_code, model_code, year, period)
);
CREATE INDEX idx_insurance_prices_period ON insurance_prices (period);

CREATE TABLE cpi_index (
    period INTEGER PRIMARY KEY,
    idx    REAL NOT NULL
);

CREATE TABLE source_files (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    year        INTEGER NOT NULL,
    month       INTEGER NOT NULL,
    revision    INTEGER NOT NULL,
    file_name   TEXT NOT NULL,
    row_count   INTEGER NOT NULL,
    imported_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (year, month)
);
