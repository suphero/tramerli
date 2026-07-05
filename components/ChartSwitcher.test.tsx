import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect } from "vitest";
import { ChartSwitcher } from "@/components/ChartSwitcher";

const history = [
  { period: "2026-04-01", price: 950_000, valid_from: "2026-04-01", valid_to: "2026-05-01" },
  { period: "2026-05-01", price: 1_000_000, valid_from: "2026-05-01", valid_to: "2026-06-01" },
];
const yearPrices = [
  { year: 2025, price: 800_000 },
  { year: 2026, price: 1_000_000 },
];

it("renders segmented buttons and switches charts", async () => {
  render(<ChartSwitcher history={history} yearPrices={yearPrices} highlightYear={2026} />);
  const zaman = screen.getByRole("button", { name: /araç değer değişimi/i });
  const yas = screen.getByRole("button", { name: /yaşa göre değer/i });
  expect(zaman).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("region", { name: /değer-zaman grafiği/i })).toBeInTheDocument();
  await userEvent.click(yas);
  expect(yas).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("region", { name: /yıllara göre güncel değer/i })).toBeInTheDocument();
});

it("falls back to ValueChart alone when age series has <2 points", () => {
  render(<ChartSwitcher history={history} yearPrices={[yearPrices[0]]} />);
  expect(screen.queryByRole("button", { name: /yaşa göre değer/i })).toBeNull();
  expect(screen.getByRole("region", { name: /değer-zaman grafiği/i })).toBeInTheDocument();
});

it("falls back to DepreciationChart alone when time series has <2 points", () => {
  render(<ChartSwitcher history={[history[0]]} yearPrices={yearPrices} highlightYear={2026} />);
  expect(screen.queryByRole("button", { name: /yaşa göre değer/i })).toBeNull();
  expect(screen.queryByRole("button", { name: /araç değer değişimi/i })).toBeNull();
  expect(screen.getByRole("region", { name: /yıllara göre güncel değer/i })).toBeInTheDocument();
});

it("renders nothing when both series have <2 points", () => {
  const { container } = render(<ChartSwitcher history={[history[0]]} yearPrices={[yearPrices[0]]} />);
  expect(container).toBeEmptyDOMElement();
});

it("fxByPeriod verilince ₺/$ toggle görünür", () => {
  const fxHistory = [
    { period: "2024-04-01", price: 300000, valid_from: "2024-04-01", valid_to: "2024-05-01" },
    { period: "2024-05-01", price: 330000, valid_from: "2024-05-01", valid_to: "2024-06-01" },
  ];
  render(<ChartSwitcher history={fxHistory} fxByPeriod={{ "202404": 32, "202405": 33 }} />);
  expect(screen.getByRole("button", { name: "$" })).toBeInTheDocument();
});
