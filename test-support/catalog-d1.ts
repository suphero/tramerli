import { readdirSync, readFileSync } from "node:fs";
import { makeTestD1 } from "./d1-sqlite.mjs";

const migrations = "d1/migrations";
const schema = readdirSync(migrations)
  .sort()
  .map((file) => readFileSync(`${migrations}/${file}`, "utf8"))
  .join("\n");

const months = [
  { period: 202604, from: "2026-04-01", to: "2026-05-01" },
  { period: 202605, from: "2026-05-01", to: "2026-06-01" },
  { period: 202606, from: "2026-06-01", to: "2026-07-01" },
];

/** Bütün migration'lar, iki marka, slug'ı çakışan iki model, üç aylık fiyat ve kur. */
export function makeCatalogD1() {
  const d1 = makeTestD1(schema);
  d1._sqlite.exec(`
    INSERT INTO brands (code, name) VALUES (3, 'BMW'), (7, 'Citroën');
    INSERT INTO models (brand_code, code, name) VALUES (3, 520, '520i A'), (3, 521, '520i-A'), (7, 1, 'C3');
    INSERT INTO fx_index (period, usd) VALUES (202604, 40.5), (202605, 41), (202606, 42.25);
  `);
  addVehicle(d1, { brand: 3, model: 520, year: 2020 }, [1500000, 1600000, 1650000]);
  addVehicle(d1, { brand: 3, model: 520, year: 2021 }, [1700000, 1800000, 1900001]);
  addVehicle(d1, { brand: 3, model: 521, year: 2020 }, [900000, 950000, 990000]);
  addVehicle(d1, { brand: 7, model: 1, year: 2020 }, [700000, 710000, 720000]);
  for (const { period } of months) completeMonth(d1, period);
  return d1;
}

export type TestD1 = ReturnType<typeof makeTestD1>;
type Vehicle = { brand: number; model: number; year: number };

/** `prices`: Nisan, Mayıs ve Haziran 2026 fiyatları. */
export function addVehicle(d1: TestD1, { brand, model, year }: Vehicle, prices: [number, number, number]) {
  d1._sqlite.prepare("INSERT INTO model_years (year, brand_code, model_code) VALUES (?, ?, ?)").run(year, brand, model);
  months.forEach(({ period, from, to }, i) => addPrice(d1, { brand, model, year }, { period, from, to, price: prices[i] }));
}

export function addPrice(
  d1: TestD1, { brand, model, year }: Vehicle, { period, from, to, price }: { period: number; from: string; to: string; price: number },
) {
  d1._sqlite
    .prepare("INSERT INTO insurance_prices (brand_code, model_code, year, period, valid_from, valid_to, price) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(brand, model, year, period, from, to, price);
}

/** Ingest bu kaydı ayın bütün fiyatlarından sonra yazar. */
export function completeMonth(d1: TestD1, period: number) {
  d1._sqlite
    .prepare("INSERT INTO source_files (year, month, revision, file_name, row_count) VALUES (?, ?, 1, ?, 1)")
    .run(Math.floor(period / 100), period % 100, `${period}R1.xlsx`);
}
