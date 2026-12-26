// @vitest-environment node
// lib/ içindeki saf fonksiyonların sonuçlarını Blood testlerine çevirir: TS davranışı
// değişirse bu test, Blood geride kalırsa `blood test` kırılır. Yenilemek için:
// npx vitest run scripts/blood-golden.test.ts -u
import { expect, it } from "vitest";
import { calculate, calculateSeries, type DatedTramer, type MonthPriceInput } from "@/lib/calc";
import { currentYear, formatCurrency, formatMonthYear, formatPercent, formatPriceValidity, formatSignedPercent, isPriceStale } from "@/lib/format";
import { clampTramersToVehicleYear, isValidISODate, parseTramerParams, serializeTramerParams } from "@/lib/share";
import { slugify, slugMaps } from "@/lib/slug";
import { str } from "./blood-literal";

type Tramer = { date: string; amount: number };
type Item = { code: number; name: string };

function int(n: number): string {
  if (!Number.isSafeInteger(n)) throw new Error(`i64 olarak yazılamaz: ${n}`);
  return String(n);
}

function float(n: number): string {
  const s = String(n);
  if (!Number.isFinite(n)) throw new Error(`f64 olarak yazılamaz: ${s}`);
  return /[.e]/.test(s) ? s : `${s}.0`;
}

const holds = (call: string, expected: boolean) => (expected ? call : `!${call}`);
const list = <T>(items: T[], write: (item: T) => string) => `[${items.map(write).join(", ")}]`;
const tramer = (t: Tramer) => `tramer.Tramer { date: ${str(t.date)}, amount: ${int(t.amount)} }`;
const item = (i: Item) => `slug.Item { code: ${int(i.code)}, name: ${str(i.name)} }`;
const priced = (t: DatedTramer) =>
  `calc.Priced { date: ${str(t.date)}, price_at_date: ${int(t.priceAtDate)}, amount: ${float(t.amount)} }`;
const month = (m: MonthPriceInput) =>
  `calc.Month { period: ${str(m.period)}, price: ${int(m.price)}, valid_to: ${str(m.validTo)} }`;

function slugged(items: Item[]): string {
  const { slugByCode } = slugMaps(items);
  return list(items, (i) =>
    `slug.Slugged { code: ${int(i.code)}, name: ${str(i.name)}, slug: ${str(slugByCode.get(i.code)!)} }`);
}

function outcome(price: number, tramers: DatedTramer[]): string {
  const r = calculate(price, tramers);
  return `calc.Outcome { current_price: ${int(r.currentPrice)}, total_ratio: ${float(r.totalRatio)}, ` +
    `current_tramer: ${int(r.currentTramer)}, value_with_tramer: ${int(r.valueWithTramer)}, ` +
    `warnings: ${list(r.warnings, str)} }`;
}

const DAY_MS = 86_400_000;
const at = (priceAtDate: number, amount: number, date = "2024-05-10"): DatedTramer => ({ date, priceAtDate, amount });

const amounts = [0, 999, 1000, 381938, 2560525, 1234567890, -1234, Number.MAX_SAFE_INTEGER];

const ratios = [
  0, 0.0004, 0.0005, 0.2562, 0.25649999, 0.9995, 1,
  // İkilikte tam yazılamayan yarımlar: Intl en kısa ondalık yazımı yuvarlar.
  0.0015, 0.0045, 0.1115, 0.2565, 0.9985, 1 / 3, 1e-7, 12.3456, -0.0001, -0.25,
];

const signedRatios = [
  0, -0.00004, 0.00005, 0.096, -0.007, 0.2562, 0.12345, -0.12345, 0.99995, 1, -1.5, 12.3456,
  // İkilikte tam yazılamayan yarımlar.
  0.00015, 0.00045, 0.01115, 0.02565, 1.00005, 1 / 3, 1e-7,
];

const months = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}-01`);

const validity = [
  ["2026-06-01", "2026-07-01"],
  ["2026-12-01", "2027-01-01"],
  ["2027-02-01", "2027-03-01"],
  ["2028-02-01", "2028-03-01"],
];

const staleAt = [9 * DAY_MS, 10 * DAY_MS - 1, 10 * DAY_MS, 11 * DAY_MS].map((past) => Date.UTC(2026, 11, 25) + past);

const names = [
  "ŞAHİN", "Iğdır İ", "GIULIA 2.0 200 SPRINT RWD AT", "---", "É-CLASS", "",
  "çÇğĞıİöÖşŞüÜ", "  C3 (1.2)  ", "E\u0301-CLASS", "S\u0327AHI\u0307N", "\u212Aia", "CITROËN 😀 C4", '5$ "x" \\ y',
];

const itemLists: Item[][] = [
  [],
  [{ code: 30, name: "EGEA" }, { code: 10, name: "Egea" }, { code: 20, name: "EGEA!" }],
  // 5'in adı, 2'nin çakışmadan türetilen "egea-2" slug'ına eşit.
  [{ code: 5, name: "EGEA 2" }, { code: 2, name: "EGEA" }, { code: 1, name: "EGEA" }],
  // 3'ün "egea-3" adayı da dolu: sıra eki -2'den başlar.
  [{ code: 1, name: "EGEA" }, { code: 2, name: "EGEA 3" }, { code: 3, name: "EGEA" }],
  [{ code: 7, name: "---" }, { code: 8, name: "7" }],
];

const isoDates = [
  "2023-02-29", "2024-02-29", "1900-02-29", "2000-02-29", "2024-04-31", "2024-12-31", "2024-13-01", "2024-00-10",
  "2024-01-00", "0099-01-01", "0100-01-01", "2024-1-01", "2024-01-01 ", "2024-01-01\n", "２０２４-01-01", "",
];

const eleven = Array.from({ length: 11 }, (_, i) => `2023-05-${String(i + 1).padStart(2, "0")}:${i + 1}`);

const paramLists = [
  ...[
    "2023-02-29:5", "2024-02-29:5", "2023-05-01:", "2023-05-01:1e3", "2023-05-01:-1", "2023-05-01:1.5", ":5", "x",
    "", "2023-05-01", "2023-05-01: 5 ", "2023-05-01:+5", "2023-05-01:-0", "2023-05-01:5.0", "2023-05-01:.5e1",
    "2023-05-01:1e-1", "2023-05-01:5:6", "2023-05-01:1_0", "2023-05-01:nan", "2023-05-01:inf", "2023-05-01:Infinity",
    "2023-05-01:1e400", "2023-05-01:9007199254740991",
  ].map((value) => [value]),
  [],
  eleven,
  ["x", ...eleven],
];

const clampItems: Tramer[] = ["2019-12-31", "2020-01-01", "2026-12-31", "2027-01-01"].map((date) => ({ date, amount: 5 }));
// İstanbul'da yılbaşı: 31 Aralık 21:00 UTC.
const newYear = Date.UTC(2026, 11, 31, 21);
const yearAt = [newYear - 1, newYear, Date.UTC(2027, 0, 1), Date.UTC(2027, 11, 31, 21) - 1];

const serialized: Tramer[][] = [
  [],
  [{ date: "2023-05-01", amount: 0 }, { date: "2024-02-29", amount: 25000 }],
  parseTramerParams(eleven).concat({ date: "2023-05-11", amount: 11 }),
  [{ date: "a b&ü*~", amount: 1 }],
];

const calculations: [number, DatedTramer[]][] = [
  [1000000, []],
  [1000000, [at(500000, 125000)]],
  [1000000, [at(300000, 100000), at(700000, 50000), at(900000, 12345.67)]],
  [1000000, [at(500000, 500000)]],
  [1000000, [at(500000, 500000.01)]],
  [1000000, [at(500000, 400000), at(400000, 300000)]],
  [1000000, [at(0, 5000), at(500000, 50000), at(-1, 5000)]],
  [1000000, [at(500000, -5000)]],
  // .5 sınırı: 2,5 -> 3; 0,5 -> 1; hemen altı -> 0
  [5, [at(2, 1)]],
  [1, [at(2, 1)]],
  [1, [at(1, 0.49999999999999994)]],
  [381938, [at(256052, 65601)]],
  [0, [at(2, 1)]],
];

const history: MonthPriceInput[] = [
  { period: "2024-04-01", price: 900000, validTo: "2024-05-01" },
  { period: "2024-05-01", price: 950000, validTo: "2024-06-01" },
  { period: "2024-06-01", price: 1000001, validTo: "2024-07-01" },
];
const series: [MonthPriceInput[], DatedTramer[]][] = [
  [[], [at(500000, 5000)]],
  [history, []],
  [history, [at(500000, 125000)]],
  // validTo günü o aya dahil değildir.
  [history, [at(500000, 125000, "2024-06-01")]],
  // Son ay, tarihi aralığın ötesinde olan kayıtları da sayar.
  [history, [at(500000, 125000, "2024-09-15")]],
  [history, [at(500000, 400000), at(500000, 400000, "2024-06-10"), at(0, 5000)]],
  [history, [at(500000, -5000)]],
];

const sections: Record<string, string[]> = {
  "tr.currency": amounts.map((v) => `tr.currency(${int(v)}) == ${str(formatCurrency(v))}`),
  "tr.percent": ratios.map((v) => `tr.percent(${float(v)}) == ${str(formatPercent(v))}`),
  "tr.signed_percent": signedRatios.map((v) => `tr.signed_percent(${float(v)}) == ${str(formatSignedPercent(v))}`),
  "tr.month_year": months.map((d) => `tr.month_year(${str(d)}) == ${str(formatMonthYear(d))}`),
  "tr.price_validity": validity.map(([from, to]) =>
    `tr.price_validity(${str(from)}, ${str(to)}) == ${str(formatPriceValidity(from, to))}`),
  "tr.is_stale": staleAt.map((now) =>
    holds(`tr.is_stale("2026-12-25", ${int(now)})`, isPriceStale("2026-12-25", new Date(now)))),
  "tr.current_year": yearAt.map((now) => `tr.current_year(${int(now)}) == ${int(currentYear(now))}`),
  "slug.slugify": names.map((n) => `slug.slugify(${str(n)}) == ${str(slugify(n))}`),
  "slug.assign": itemLists.map((items) => `slug.assign(${list(items, item)}) == ${slugged(items)}`),
  "tramer.is_iso_date": isoDates.map((d) => holds(`tramer.is_iso_date(${str(d)})`, isValidISODate(d))),
  "tramer.parse": paramLists.map((values) =>
    `tramer.parse(${list(values, str)}) == ${list(parseTramerParams(values), tramer)}`),
  "tramer.clamp": yearAt.map((now) =>
    `tramer.clamp(${list(clampItems, tramer)}, 2020, ${int(now)}) == ` +
    list(clampTramersToVehicleYear(clampItems, 2020, currentYear(now)), tramer)),
  "tramer.serialize": serialized.map((items) =>
    `tramer.serialize(${list(items, tramer)}) == ${str(serializeTramerParams(items))}`),
  "calc.run": calculations.map(([price, tramers]) =>
    `calc.run(${int(price)}, ${list(tramers, priced)}) == ${outcome(price, tramers)}`),
  "calc.series": series.map(([months, tramers]) =>
    `calc.series(${list(months, month)}, ${list(tramers, priced)}) == ` +
    list(calculateSeries(months, tramers), (m) =>
      `calc.MonthValue { period: ${str(m.period)}, tramersiz: ${int(m.tramersiz)}, tramerli: ${int(m.tramerli)} }`)),
};

it("Blood örnekleri TS davranışıyla günceldir", async () => {
  // Workers'ta yerel saat UTC'dir; vitest.config.ts testleri de UTC'de çalıştırır.
  expect(new Date(2026, 0, 1).getTime()).toBe(Date.UTC(2026, 0, 1));

  const tests = Object.entries(sections).map(([name, asserts]) =>
    [`test "TS ile eşit: ${name}" {`, ...asserts.map((a) => `    assert ${a}`), "}"].join("\n"));
  const src = ["// scripts/blood-golden.test.ts üretir; elle düzenleme.", ...tests].join("\n\n") + "\n";
  await expect(src).toMatchFileSnapshot("../blood/golden_tests.blood");
});
