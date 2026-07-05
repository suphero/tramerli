import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { AgeTrendChart } from "@/components/AgeTrendChart";

const points = [
  { label: "2020", value: 13.1 },
  { label: "2021", value: 13.4 },
  { label: "2022", value: 13.8 },
];

it("renders an accessible region for the trend", () => {
  render(<AgeTrendChart points={points} label="Ortalama yaş trendi" />);
  expect(screen.getByRole("region", { name: /ortalama yaş trendi/i })).toBeInTheDocument();
});

it("returns nothing for fewer than 2 points", () => {
  const { container } = render(<AgeTrendChart points={[{ label: "2025", value: 14 }]} label="x" />);
  expect(container).toBeEmptyDOMElement();
});
