#!/usr/bin/env node
// scripts/build-turkey-map.mjs
//
// Regenerates components/turkey-map-paths.ts: 81 Turkey province SVG outline
// paths keyed by TÜİK REF_AREA code, built from Natural Earth 10m admin-1
// boundaries (public domain — https://www.naturalearthdata.com/about/terms-of-use/).
//
// Pipeline:
//   1. Download (or reuse --input) the NE admin-1 states/provinces GeoJSON,
//      filter to Turkey's 81 provinces (properties.admin === "Turkey").
//   2. Simplify with mapshaper (via npx) — `keep-shapes` so no small province
//      collapses to nothing.
//   3. Project lon/lat -> SVG coordinates with a plain Mercator formula, fit
//      to TURKEY_MAP_VIEWBOX, y flipped (SVG y grows downward). NOTE: the raw
//      `ln(tan(pi/4 + lat*pi/360))` term is in radians while `lon` is in
//      degrees — left uncorrected, that mismatch (factor of 180/pi) crushes
//      the map to a ~130:1 sliver, so we scale the y term by 180/pi before
//      fitting, to keep Turkey's real ~2.3:1 width:height silhouette.
//   4. Match each NE feature's `name` to a TÜİK REF_AREA code (from the
//      ingest repo's SDMX fixture) via normalized (tr-TR lower + accent
//      strip) string comparison, plus a manual OVERRIDES map for the small
//      number of NE spelling mismatches/typos. Asserts exactly 81 matches;
//      prints unmatched names from both sides and exits 1 otherwise.
//   5. Writes components/turkey-map-paths.ts (committed; this script does
//      not need to be re-run unless Natural Earth or the TÜİK REF_AREA
//      codelist changes).
//
// Usage:
//   node scripts/build-turkey-map.mjs [--input <path-to-ne-geojson>] [--simplify <pct>]
//
// --input lets you reuse an already-downloaded copy of the ~39MB Natural
// Earth file instead of re-downloading it every run. That file (and any
// intermediate GeoJSON) must NOT be committed — only the generated .ts is.

import { writeFileSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const NE_URL =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const OUTPUT_PATH = path.join(REPO_ROOT, "components", "turkey-map-paths.ts");
// Sibling repo per CLAUDE.md: tramerli/ (this repo) and tramerli/tramerli-ingest/
// live side by side inside the non-git container folder.
const DEFAULT_TUIK_FIXTURE = path.join(
  REPO_ROOT,
  "..",
  "tramerli-ingest",
  "test-support",
  "fixtures",
  "tuik-devir.json",
);

const VB_W = 1000;
const VB_H = 420;
const TURKEY_MAP_VIEWBOX = `0 0 ${VB_W} ${VB_H}`;
const DEFAULT_SIMPLIFY_PCT = 20;

// -- CLI args ----------------------------------------------------------------

function parseArgs(argv) {
  const args = { input: null, simplify: DEFAULT_SIMPLIFY_PCT, tuikFixture: DEFAULT_TUIK_FIXTURE };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--input") args.input = argv[++i];
    else if (argv[i] === "--simplify") args.simplify = Number(argv[++i]);
    else if (argv[i] === "--tuik-fixture") args.tuikFixture = argv[++i];
  }
  return args;
}

// -- TÜİK REF_AREA codelist ---------------------------------------------------

/** Reads the 82 REF_AREA {id, name} entries (incl. "TR") out of the ingest
 *  repo's SDMX-JSON fixture and drops the country-level "TR" row. */
function loadTuikProvinces(fixturePath) {
  const raw = JSON.parse(readFileSync(fixturePath, "utf8"));
  const seriesDims = raw.data.structure.dimensions.series;
  const refArea = seriesDims.find((d) => d.id === "REF_AREA");
  if (!refArea) throw new Error(`REF_AREA dimension not found in ${fixturePath}`);
  const provinces = refArea.values.filter((v) => v.id !== "TR");
  if (provinces.length !== 81) {
    throw new Error(`Expected 81 TÜİK provinces (excl. TR), got ${provinces.length}`);
  }
  return provinces.map((v) => ({ code: v.id, name: v.name }));
}

// -- name normalization --------------------------------------------------------

function normalize(name) {
  return name
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Natural Earth `properties.name` (normalized) -> TÜİK il adı (normalized).
// Everything else matches directly after normalize(); these are NE's own
// spelling quirks (an abbreviation and two apparent typos in the 10m dataset).
const OVERRIDES = {
  "k. maras": normalize("Kahramanmaraş"), // NE: "K. Maras" (abbreviated)
  kinkkale: normalize("Kırıkkale"), // NE typo: "Kinkkale"
  zinguldak: normalize("Zonguldak"), // NE typo: "Zinguldak"
};

/** Matches NE features to TÜİK {code,name} rows. Throws (after printing both
 *  unmatched lists) unless every one of the 81 TÜİK provinces is matched
 *  exactly once. Returns a Map<neFeature, {code,name}>. */
function matchProvinces(neFeatures, tuikProvinces) {
  const tuikByNorm = new Map(tuikProvinces.map((p) => [normalize(p.name), p]));
  const matches = new Map();
  const unmatchedNe = [];
  const matchedTuikNorms = new Set();

  for (const feature of neFeatures) {
    const neName = feature.properties.name;
    const norm = normalize(neName);
    const lookupKey = OVERRIDES[norm] ?? norm;
    const tuik = tuikByNorm.get(lookupKey);
    if (!tuik) {
      unmatchedNe.push(neName);
      continue;
    }
    matches.set(feature, tuik);
    matchedTuikNorms.add(lookupKey);
  }

  const unmatchedTuik = tuikProvinces.filter((p) => !matchedTuikNorms.has(normalize(p.name)));

  if (matches.size !== 81 || unmatchedNe.length > 0 || unmatchedTuik.length > 0) {
    console.error(`Province matching failed: ${matches.size}/81 matched.`);
    console.error("Unmatched Natural Earth names:", unmatchedNe);
    console.error(
      "Unmatched TÜİK names:",
      unmatchedTuik.map((p) => `${p.code} ${p.name}`),
    );
    process.exit(1);
  }

  return matches;
}

// -- projection: plain Mercator, fit to viewBox --------------------------------

/** ln(tan(pi/4 + lat*pi/360)) scaled to degree-equivalent units (see the
 *  file-header note) so it's commensurate with `lon` for aspect-correct
 *  fitting. */
function mercatorY(lat) {
  return (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
}

function forEachRing(geometry, fn) {
  if (geometry.type === "Polygon") geometry.coordinates.forEach(fn);
  else if (geometry.type === "MultiPolygon") geometry.coordinates.forEach((poly) => poly.forEach(fn));
  else throw new Error(`Unsupported geometry type: ${geometry.type}`);
}

function computeBounds(features) {
  let lonMin = Infinity;
  let lonMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const feature of features) {
    forEachRing(feature.geometry, (ring) => {
      for (const [lon, lat] of ring) {
        if (lon < lonMin) lonMin = lon;
        if (lon > lonMax) lonMax = lon;
        const y = mercatorY(lat);
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
      }
    });
  }
  return { lonMin, lonMax, yMin, yMax };
}

function makeProjector(bounds) {
  const geoW = bounds.lonMax - bounds.lonMin;
  const geoH = bounds.yMax - bounds.yMin;
  const scale = Math.min(VB_W / geoW, VB_H / geoH);
  const xOffset = (VB_W - geoW * scale) / 2;
  const yOffset = (VB_H - geoH * scale) / 2;
  return ([lon, lat]) => {
    const x = (lon - bounds.lonMin) * scale + xOffset;
    const yRaw = (mercatorY(lat) - bounds.yMin) * scale + yOffset;
    const y = VB_H - yRaw; // invert: SVG y grows downward, north should render near the top
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  };
}

function ringToPathSegment(ring, project) {
  const points = ring.map(project);
  // GeoJSON rings repeat the first point as the last; drop the duplicate,
  // the `Z` command already closes the path.
  let n = points.length;
  if (n > 1 && points[0][0] === points[n - 1][0] && points[0][1] === points[n - 1][1]) n--;
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 1; i < n; i++) d += `L${points[i][0]},${points[i][1]}`;
  return `${d}Z`;
}

/** Concatenates every ring (all polygon parts + holes) of a feature into one
 *  `d` string — multi-polygon provinces (islands) render as a single path. */
function featureToPathD(feature, project) {
  const segments = [];
  forEachRing(feature.geometry, (ring) => segments.push(ringToPathSegment(ring, project)));
  return segments.join("");
}

// -- mapshaper simplification --------------------------------------------------

function simplifyWithMapshaper(inputPath, outputPath, simplifyPct) {
  execFileSync(
    "npx",
    ["--yes", "mapshaper", inputPath, "-simplify", `${simplifyPct}%`, "keep-shapes", "-o", outputPath, "format=geojson"],
    { stdio: "inherit" },
  );
}

// -- main ----------------------------------------------------------------------

async function downloadNeGeoJson(destPath) {
  console.log(`Downloading Natural Earth admin-1 GeoJSON from ${NE_URL} ...`);
  const res = await fetch(NE_URL);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(destPath, buf);
  console.log(`Saved ${(buf.length / 1e6).toFixed(1)}MB to ${destPath}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const tmpDir = mkdtempSync(path.join(tmpdir(), "turkey-map-"));

  try {
    const neSourcePath = args.input ?? path.join(tmpDir, "ne_10m_admin_1_states_provinces.geojson");
    if (!args.input) await downloadNeGeoJson(neSourcePath);

    const neData = JSON.parse(readFileSync(neSourcePath, "utf8"));
    const trFeatures = neData.features.filter((f) => f.properties.admin === "Turkey");
    if (trFeatures.length !== 81) {
      throw new Error(`Expected 81 Turkey features in Natural Earth data, got ${trFeatures.length}`);
    }

    const filteredPath = path.join(tmpDir, "tr-provinces.geojson");
    writeFileSync(filteredPath, JSON.stringify({ type: "FeatureCollection", features: trFeatures }));

    const simplifiedPath = path.join(tmpDir, "tr-simplified.geojson");
    simplifyWithMapshaper(filteredPath, simplifiedPath, args.simplify);
    const simplified = JSON.parse(readFileSync(simplifiedPath, "utf8"));

    const tuikProvinces = loadTuikProvinces(args.tuikFixture);
    const matches = matchProvinces(simplified.features, tuikProvinces);
    console.log(`Matched all 81 provinces (TÜİK REF_AREA <-> Natural Earth).`);

    const bounds = computeBounds(simplified.features);
    const project = makeProjector(bounds);

    const provincePaths = simplified.features
      .map((feature) => {
        const tuik = matches.get(feature);
        return { code: tuik.code, name: tuik.name, d: featureToPathD(feature, project) };
      })
      .sort((a, b) => a.code.localeCompare(b.code));

    writeOutput(provincePaths);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

function writeOutput(provincePaths) {
  const entries = provincePaths
    .map((p) => `  { code: ${JSON.stringify(p.code)}, name: ${JSON.stringify(p.name)}, d: ${JSON.stringify(p.d)} },`)
    .join("\n");

  const contents = `// GENERATED FILE — do not hand-edit. Regenerate with:
//   node scripts/build-turkey-map.mjs
//
// Source: Natural Earth 10m Cultural Vectors, admin-1 states/provinces
// (public domain — https://www.naturalearthdata.com/about/terms-of-use/),
// simplified with mapshaper and projected with a plain Mercator formula.
// Province codes are TÜİK REF_AREA codes (DF_MOTORLU_KARA_TASIT_DEVRI_YAPILAN_V3
// SDMX codelist).

export type ProvincePath = { code: string; name: string; d: string };

export const TURKEY_MAP_VIEWBOX = ${JSON.stringify(TURKEY_MAP_VIEWBOX)};

export const PROVINCE_PATHS: ProvincePath[] = [
${entries}
];
`;

  writeFileSync(OUTPUT_PATH, contents);
  console.log(`Wrote ${OUTPUT_PATH} (${(contents.length / 1024).toFixed(1)}KB, ${provincePaths.length} provinces)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
