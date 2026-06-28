import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ValueChart } from "@/components/ValueChart";

const history = [
  { period: "2024-01-01", price: 1000000, valid_from: "2024-01-01", valid_to: "2024-02-01" },
  { period: "2024-02-01", price: 900000, valid_from: "2024-02-01", valid_to: "2024-03-01" },
];

describe("ValueChart", () => {
  it("hides the detail table by default and reveals it on 'Detay göster'", () => {
    render(<ValueChart history={history} />);
    expect(screen.queryByText(/Ocak 2024/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.getByText(/Ocak 2024/i)).toBeInTheDocument();
    expect(screen.getByText(/Şubat 2024/i)).toBeInTheDocument();
    expect(screen.getByText(/1\.000\.000/)).toBeInTheDocument();
  });

  it("toggles the button label between 'Detay göster' and 'Detayı gizle'", () => {
    render(<ValueChart history={history} />);
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.getByRole("button", { name: /detayı gizle/i })).toBeInTheDocument();
  });

  it("adds a tramerli column when series is given (in the expanded table)", () => {
    render(
      <ValueChart
        history={history}
        series={[
          { period: "2024-01-01", tramersiz: 1000000, tramerli: 1000000 },
          { period: "2024-02-01", tramersiz: 900000, tramerli: 810000 },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.getByText(/810\.000/)).toBeInTheDocument();
  });

  it("labels the single column 'Piyasa Değeri' and shows no Tramerli when there is no tramer", () => {
    render(<ValueChart history={history} />);
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.getByText("Piyasa Değeri")).toBeInTheDocument();
    expect(screen.queryByText("Tramerli")).toBeNull();
  });

  it("does not add a Tramerli column when the series equals the market value", () => {
    render(
      <ValueChart
        history={history}
        series={[
          { period: "2024-01-01", tramersiz: 1000000, tramerli: 1000000 },
          { period: "2024-02-01", tramersiz: 900000, tramerli: 900000 },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.queryByText("Tramerli")).toBeNull();
  });

  it("renders nothing with fewer than two points", () => {
    const { container } = render(<ValueChart history={history.slice(0, 1)} />);
    expect(container).toBeEmptyDOMElement();
  });
});
