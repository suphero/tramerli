// Static TÜİK MARKA (brand) code -> raw label mapping — sourced once from the
// MARKA dimension codelist in DF_MOTORLU_KARA_TASIT_MARKA_V2 SDMX (see
// tramerli-ingest/test-support/fixtures/tuik-marka.json, data.structure.dimensions.series
// MARKA.values), 58 entries: 56 real brands + "_O" (Diğer) + "_T" (Toplam).
//
// v1 is MAPPING-FREE (spec 2026-07-03-marka-kayit-design.md "Eşleme kararı"):
// this is TÜİK's own label, not a link to the TSB catalog (`lib/tuik-brands.ts`
// with tsbSlug/note is a deferred Faz 2). Kept as a literal array on purpose —
// no runtime fixture read, no dependency on the sibling ingest repo at
// build/deploy time (same rationale as lib/provinces.ts).
export type TuikBrandName = { code: string; name: string };

export const TUIK_BRAND_NAMES: TuikBrandName[] = [
  { code: "10680", name: "ALFA ROMEO" },
  { code: "10800", name: "ALPINE" },
  { code: "11560", name: "AUDI" },
  { code: "12230", name: "BENTLEY" },
  { code: "12640", name: "BMW" },
  { code: "13210", name: "BYD" },
  { code: "13620", name: "CHERY" },
  { code: "13650", name: "CHEVROLET" },
  { code: "13710", name: "CHRYSLER" },
  { code: "13750", name: "CITROEN" },
  { code: "32780", name: "CUPRA" },
  { code: "14550", name: "DACIA" },
  { code: "14620", name: "DAIHATSU" },
  { code: "15300", name: "DODGE" },
  { code: "31310", name: "DS" },
  { code: "16560", name: "FIAT" },
  { code: "16750", name: "FORD" },
  { code: "17130", name: "GEELY" },
  { code: "18640", name: "HONDA" },
  { code: "18910", name: "HYUNDAI" },
  { code: "18990", name: "IKCO" },
  { code: "19050", name: "INFINITI" },
  { code: "19180", name: "ISUZU" },
  { code: "33060", name: "JAECOO" },
  { code: "19440", name: "JAGUAR" },
  { code: "19510", name: "JEEP" },
  { code: "20340", name: "KIA" },
  { code: "20900", name: "LADA" },
  { code: "20970", name: "LAMBORGHINI" },
  { code: "21010", name: "LANCIA" },
  { code: "21020", name: "LAND ROVER" },
  { code: "22090", name: "MAZDA" },
  { code: "22260", name: "MERCEDES-BENZ" },
  { code: "22450", name: "MG" },
  { code: "22560", name: "MINI" },
  { code: "22620", name: "MITSUBISHI" },
  { code: "32990", name: "NETA" },
  { code: "23430", name: "NISSAN" },
  { code: "33440", name: "OMODA" },
  { code: "23830", name: "OPEL" },
  { code: "24820", name: "PEUGEOT" },
  { code: "25070", name: "PORSCHE" },
  { code: "25610", name: "RENAULT" },
  { code: "25960", name: "ROVER" },
  { code: "26040", name: "SAAB" },
  { code: "26630", name: "SEAT" },
  { code: "27200", name: "SKODA" },
  { code: "27250", name: "SMART" },
  { code: "27760", name: "SUBARU" },
  { code: "27880", name: "SUZUKI" },
  { code: "33270", name: "SWM" },
  { code: "28540", name: "TESLA" },
  { code: "33430", name: "TOGG" },
  { code: "28950", name: "TOYOTA" },
  { code: "30050", name: "VOLKSWAGEN" },
  { code: "30080", name: "VOLVO" },
  { code: "_O", name: "Diğer" },
  { code: "_T", name: "Toplam" },
];

const BY_CODE = new Map(TUIK_BRAND_NAMES.map((b) => [b.code, b.name]));

/** TÜİK marka kodunu ham etikete çevirir; bilinmeyen kod (fixture'a yeni marka
 *  eklendiyse) düz kodu döner — sayfa çökmez, satır düşmez (eksiksizlik korunur).
 *  NOT: TÜİK katalog değişikliği CI'da OTOMATİK yakalanmaz (liste bu dosyaya sabit);
 *  yeni marka, tabloda ham sayısal koduyla görünerek kendini belli eder — o zaman
 *  bu liste fixture'dan yeniden üretilir. */
export function brandName(code: string): string {
  return BY_CODE.get(code) ?? code;
}
