// Ada derlemesinin (vite.islands.config.ts) manifestinden worker/generated/assets.json'ı
// yazar: Blood sayfalarının <head>'ine giren dosya yolları ve GA kimliği. Site görselini de statik dosya yapar.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const ENTRY = "islands/main.tsx";
const BASE = "/_b/";

export function assetsFromManifest(manifest, gaId) {
  const entry = manifest[ENTRY];
  if (!entry?.isEntry) throw new Error(`Vite manifestinde giriş yok: ${ENTRY}`);
  if (!entry.file) throw new Error(`${ENTRY} için JS üretilmemiş`);

  // Statik içe aktarılan parçaları tarayıcı kendisi yükler ama CSS'lerini yüklemez.
  const css = new Set();
  const seen = new Set();
  const visit = (key) => {
    if (seen.has(key)) return;
    seen.add(key);
    manifest[key].css?.forEach((file) => css.add(BASE + file));
    manifest[key].imports?.forEach(visit);
  };
  visit(ENTRY);
  if (css.size === 0) throw new Error(`${ENTRY} için CSS üretilmemiş`);

  return { css: [...css], js: [BASE + entry.file], ga_id: gaId };
}

function main() {
  const root = path.resolve(import.meta.dirname, "..");
  const viteDir = path.join(root, ".open-next/assets/_b/.vite");
  const manifest = JSON.parse(readFileSync(path.join(viteDir, "manifest.json"), "utf8"));
  const gaId = loadEnv("production", root, "NEXT_PUBLIC_").NEXT_PUBLIC_GA_ID ?? "";
  const assets = assetsFromManifest(manifest, gaId);

  // Next bu görseli her istekte Worker'da sunar. Aynı adreste statik dosya olunca Worker hiç çalışmaz.
  copyFileSync(path.join(root, "app/opengraph-image.png"), path.join(root, ".open-next/assets/opengraph-image.png"));

  const outDir = path.join(root, "worker/generated");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "assets.json"), JSON.stringify(assets, null, 2) + "\n");
  rmSync(viteDir, { recursive: true }); // assets klasöründeki her dosya yayımlanır
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
