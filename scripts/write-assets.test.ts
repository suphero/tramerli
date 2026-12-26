// @vitest-environment node
import { describe, expect, it } from "vitest";
import { assetsFromManifest } from "./write-assets.mjs";

const manifest = {
  "islands/main.tsx": {
    file: "main-abc.js", isEntry: true, css: ["main-def.css"], imports: ["_shared-1.js"], assets: ["a.woff2"],
  },
  "_shared-1.js": { file: "shared-1.js", css: ["shared-2.css"], imports: ["_shared-1.js"] },
  "lazy.tsx": { file: "lazy.js", css: ["lazy.css"], isDynamicEntry: true },
};

describe("assetsFromManifest", () => {
  it("girişin JS'ini ve statik içe aktarımlarıyla birlikte CSS'ini /_b/ yoluyla verir", () => {
    expect(assetsFromManifest(manifest, "G-1")).toEqual({
      css: ["/_b/main-def.css", "/_b/shared-2.css"],
      js: ["/_b/main-abc.js"],
      ga_id: "G-1",
    });
  });

  it("giriş manifestte yoksa hata verir", () => {
    expect(() => assetsFromManifest({ "lazy.tsx": manifest["lazy.tsx"] }, "")).toThrow("islands/main.tsx");
  });

  it("girişin JS dosyası yoksa hata verir", () => {
    expect(() => assetsFromManifest({ "islands/main.tsx": { isEntry: true, css: ["main.css"] } }, "")).toThrow("JS");
  });

  it("girişin CSS'i yoksa hata verir", () => {
    expect(() => assetsFromManifest({ "islands/main.tsx": { file: "main.js", isEntry: true } }, "")).toThrow("CSS");
  });
});
