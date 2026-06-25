import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn().mockResolvedValue([{ code: 3, name: "BMW", slug: "bmw" }]),
}));
import Page from "./page";
it("year hub lists brands linking to brand hubs", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020" }) });
  render(ui);
  expect(screen.getByRole("link", { name: "BMW" })).toHaveAttribute("href", "/hesapla/2020/bmw");
});
