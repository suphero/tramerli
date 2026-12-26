// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { build, type Rolldown } from "vite";

const root = path.resolve(__dirname, "..");
let output: Rolldown.RolldownOutput["output"];

beforeAll(async () => {
  const result = await build({
    configFile: path.join(root, "vite.islands.config.ts"),
    logLevel: "warn",
    build: { write: false },
  });
  output = (result as Rolldown.RolldownOutput).output;
}, 60_000);

describe("ada derlemesi", () => {
  it("pakete Next modülü ve sunucu kodu girmez", () => {
    const modules = output
      .flatMap((file) => (file.type === "chunk" ? file.moduleIds : []))
      .filter((id) => path.isAbsolute(id))
      .map((id) => path.relative(root, id));
    expect(modules).toContain(path.join("components", "VehicleCalculator.tsx"));

    const own = modules.filter((id) => !id.startsWith("node_modules"));
    expect(own.filter((id) => !/^(islands|components|lib)\//.test(id))).toEqual([]);
    expect(modules.filter((id) => /node_modules\/(next|@next|@opennextjs|server-only)\//.test(id))).toEqual([]);
  });

  it("CSS, Blood şablonlarındaki her sınıfı içerir", () => {
    const css = output
      .map((file) => (file.type === "asset" && file.fileName.endsWith(".css") ? String(file.source) : ""))
      .join("");
    const styled = new Set(
      [...css.matchAll(/\.((?:\\.|[\w-])+)/g)].map((match) => match[1].replaceAll("\\", "")),
    );
    const templates = readdirSync(path.join(root, "blood"))
      .filter((name) => name.endsWith(".blood") && !name.endsWith("_tests.blood"))
      .map((name) => readFileSync(path.join(root, "blood", name), "utf8"))
      .join("\n");
    const used = new Set(
      [...templates.matchAll(/class="([^"]+)"/g)].flatMap((match) => match[1].split(/\s+/)),
    );
    expect(used.size).toBeGreaterThan(30);
    // Kendi stili olmayan işaret sınıfları.
    const markers = /^(group\/|lucide)/;
    expect([...used].filter((name) => !styled.has(name) && !markers.test(name))).toEqual([]);
  });

  it("yalnızca latin ve latin-ext, 400-700 woff2 dosyaları çıkar", () => {
    const fonts = output.map((file) => file.fileName).filter((name) => /\.(woff2?|ttf|otf)$/.test(name));
    const faces = fonts.map((name) => name.replace(/^ibm-plex-sans-(.+)-normal-.+\.woff2$/, "$1")).sort();
    expect(faces).toEqual(
      ["latin", "latin-ext"].flatMap((set) => [400, 500, 600, 700].map((weight) => `${set}-${weight}`)).sort(),
    );
  });
});
