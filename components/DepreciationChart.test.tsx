import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { DepreciationChart } from "@/components/DepreciationChart";

const series = [
  { year: 2024, price: 600_000 },
  { year: 2025, price: 800_000 },
  { year: 2026, price: 1_000_000 },
];

it("renders an accessible section with the summary line (amount + ratio)", () => {
  render(<DepreciationChart series={series} label="Yıllara göre güncel değer" />);
  expect(screen.getByRole("region", { name: /yıllara göre güncel değer/i })).toBeInTheDocument();
  // avg: −200.000 / −%22,5 (formatSignedPercent virgüllü, U+2212)
  expect(screen.getByText(/ortalama fark/i).textContent).toContain("−₺200.000");
  expect(screen.getByText(/ortalama fark/i).textContent).toContain("−%22,5");
});

it("renders the note when provided", () => {
  render(<DepreciationChart series={series} label="x" note="Medyan gösterge niteliğindedir." />);
  expect(screen.getByText(/gösterge niteliğindedir/i)).toBeInTheDocument();
});

it("two points render (no threshold)", () => {
  const { container } = render(
    <DepreciationChart series={series.slice(1)} label="x" />
  );
  expect(container).not.toBeEmptyDOMElement();
});

it("fewer than 2 points → nothing", () => {
  const { container } = render(<DepreciationChart series={[series[0]]} label="x" />);
  expect(container).toBeEmptyDOMElement();
});
