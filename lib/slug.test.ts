// @vitest-environment node
import { describe, it, expect } from "vitest";
import { slugify, slugMaps } from "@/lib/slug";

describe("slugify", () => {
  it("transliterates Turkish letters and lowercases", () => {
    expect(slugify("Şahin Öztürk")).toBe("sahin-ozturk");
    expect(slugify("İGÜ ıçğ")).toBe("igu-icg");
  });
  it("collapses non-alphanumerics to single dash and trims", () => {
    expect(slugify("  A/B  C--D ")).toBe("a-b-c-d");
  });
});

describe("slugMaps", () => {
  it("first (lowest code) claimant keeps the bare slug; collisions get -code", () => {
    const { slugByCode, codeBySlug } = slugMaps([
      { code: 10, name: "Focus" },
      { code: 3, name: "Focus" },
    ]);
    expect(slugByCode.get(3)).toBe("focus");       // lowest code wins bare
    expect(slugByCode.get(10)).toBe("focus-10");
    expect(codeBySlug.get("focus")).toBe(3);
    expect(codeBySlug.get("focus-10")).toBe(10);
  });
  it("empty name falls back to the code", () => {
    const { slugByCode } = slugMaps([{ code: 7, name: "///" }]);
    expect(slugByCode.get(7)).toBe("7");
  });
});
