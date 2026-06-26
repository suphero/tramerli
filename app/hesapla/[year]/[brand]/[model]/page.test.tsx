import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getVehicle: vi.fn().mockResolvedValue({
    year: 2020, brand: { code: 3, name: "BMW", slug: "bmw" }, model: { code: 520, name: "520I", slug: "520i" },
    current_price: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", years: [2019, 2020, 2021] }),
  getCatalogModels: vi.fn().mockResolvedValue([{ code: 520, name: "520I", slug: "520i" }]),
  getPriceHistory: vi.fn().mockResolvedValue([
    { period: "2026-05-01", price: 1700000, valid_from: "2026-05-01", valid_to: "2026-06-01" },
    { period: "2026-06-01", price: 1650000, valid_from: "2026-06-01", valid_to: "2026-07-01" },
  ]),
}));
vi.mock("@/components/VehicleCalculator", () => ({ VehicleCalculator: () => <div data-testid="calc" /> }));

import Page from "./page";

it("renders the H1 with the value-oriented title and embeds the calculator", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }) });
  render(ui);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("BMW 520I kaç para eder");
  expect(screen.getByTestId("calc")).toBeInTheDocument();
});

it("offers a link to calculate another vehicle", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }) });
  render(ui);
  expect(
    screen.getByRole("link", { name: /başka bir araç hesapla/i })
  ).toHaveAttribute("href", "/hesapla");
});

it("shows the freshness stamp and the unique description paragraph (SSR/SEO content)", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }) });
  render(ui);
  expect(screen.getAllByText(/Haziran 2026 dönemi/i).length).toBeGreaterThan(0);
  expect(screen.getByText(/güncel TSB kasko referans değeri/i)).toBeInTheDocument();
});
