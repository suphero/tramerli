import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { DistributionChart } from "@/components/DistributionChart";

const points = Array.from({ length: 10 }, (_, i) => ({ label: String(2016 + i), value: 1000 + i * 100 }));

it("renders an accessible region for the distribution", () => {
  render(<DistributionChart points={points} label="Model yılı dağılımı" />);
  expect(screen.getByRole("region", { name: /model yılı dağılımı/i })).toBeInTheDocument();
});

it("returns nothing for fewer than 2 points", () => {
  const { container } = render(<DistributionChart points={[{ label: "2025", value: 1 }]} label="x" />);
  expect(container).toBeEmptyDOMElement();
});
