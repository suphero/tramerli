import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { StatsChart } from "@/components/StatsChart";

const series = Array.from({ length: 40 }, (_, i) => ({
  period: 202301 + Math.floor(i / 12) * 100 + (i % 12),
  value: 100000 + i * 1000,
}));

it("renders an accessible section for the series", () => {
  render(<StatsChart series={series} label="Aylık yeni kayıt" />);
  expect(screen.getByRole("region", { name: /aylık yeni kayıt/i })).toBeInTheDocument();
});

it("returns nothing for a series shorter than 2 points", () => {
  const { container } = render(<StatsChart series={[{ period: 202605, value: 1 }]} label="x" />);
  expect(container).toBeEmptyDOMElement();
});
