import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn().mockResolvedValue([{ code: 3, name: "BMW", slug: "bmw" }]),
  getCatalogModels: vi.fn().mockResolvedValue([{ code: 520, name: "520I", slug: "520i" }]),
}));
import Page from "./page";
it("brand hub lists models linking to leaf pages", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw" }) });
  render(ui);
  expect(screen.getByRole("link", { name: "520I" })).toHaveAttribute("href", "/hesapla/2020/bmw/520i");
});
