import { describe, it, expect } from "vitest";
import { formatCurrency, formatPercent } from "@/lib/format";

describe("formatCurrency", () => {
  it("formats whole TRY with no decimals", () => {
    // Non-breaking spaces are used by Intl; normalize before asserting.
    expect(formatCurrency(381938).replace(/ /g, " ")).toBe("₺381.938");
  });
  it("formats zero", () => {
    expect(formatCurrency(0).replace(/ /g, " ")).toBe("₺0");
  });
});

describe("formatPercent", () => {
  it("formats a ratio as tr-TR percent with one decimal", () => {
    expect(formatPercent(0.2562).replace(/ /g, " ")).toBe("%25,6");
  });
  it("formats zero", () => {
    expect(formatPercent(0).replace(/ /g, " ")).toBe("%0");
  });
});
