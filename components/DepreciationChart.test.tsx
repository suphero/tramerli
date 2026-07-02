import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { DepreciationChart, ChartTooltip } from "@/components/DepreciationChart";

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

// Spec İlke #3: tooltip farkı da özet satırıyla aynı yönde — eski − yeni (yaşlanma),
// oran paydası yeni yılın (bu noktanın) fiyatı.
it("ChartTooltip: fark yaşlanma yönünde (eski − yeni), payda yeni fiyat", () => {
  const row = { year: 2025, price: 800_000, prevPrice: 600_000, prevYear: 2024 };
  render(<ChartTooltip active payload={[{ payload: row }]} />);
  const diffLine = screen.getByText(/bir yaş eskisi/i);
  expect(diffLine.textContent).toContain("Bir yaş eskisi (2024)");
  expect(diffLine.textContent).toContain("−₺200.000");
  expect(diffLine.textContent).toContain("−%25");
  expect(diffLine.className).toContain("text-destructive");
});

it("ChartTooltip: prevPrice null (boşluklu yıl) → fark satırı yok", () => {
  const row = { year: 2025, price: 800_000, prevPrice: null, prevYear: null };
  render(<ChartTooltip active payload={[{ payload: row }]} />);
  expect(screen.queryByText(/bir yaş eskisi/i)).toBeNull();
  expect(screen.getByText(/₺800.000/)).toBeInTheDocument();
});

it("highlightYear present in series → sr-only vurgulama cümlesi render edilir", () => {
  render(<DepreciationChart series={series} label="x" highlightYear={2025} />);
  expect(screen.getByText("2025 model yılı grafikte vurgulanmıştır.")).toHaveClass("sr-only");
});

it("highlightYear series içinde yoksa → sr-only cümle render edilmez", () => {
  render(<DepreciationChart series={series} label="x" highlightYear={1999} />);
  expect(screen.queryByText(/model yılı grafikte vurgulanmıştır/i)).toBeNull();
});

it("highlightYear verilmezse → sr-only cümle render edilmez", () => {
  render(<DepreciationChart series={series} label="x" />);
  expect(screen.queryByText(/model yılı grafikte vurgulanmıştır/i)).toBeNull();
});
