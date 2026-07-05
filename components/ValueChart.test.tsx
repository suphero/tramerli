import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ValueChart, paddedYDomain, periodKey, toUsdRows } from "@/components/ValueChart";

describe("paddedYDomain", () => {
  it("pads by 5% of the min–max range (500k–1500k → 450k–1550k)", () => {
    expect(paddedYDomain([500000, 1500000])).toEqual([450000, 1550000]);
  });

  it("clamps the lower bound at 0 when min − pad goes negative", () => {
    // range 390k, pad 19.5k, min 10k → 10k − 19.5k < 0 → 0
    expect(paddedYDomain([10000, 400000])).toEqual([0, 419500]);
  });

  it("falls back to a value-relative band when all values are equal", () => {
    // range 0 → uses |max| (1,000,000) as the band; pad 50k
    expect(paddedYDomain([1000000, 1000000])).toEqual([950000, 1050000]);
  });
});

describe("periodKey", () => {
  it("periodKey valid_from date'ini YYYYMM'e çevirir", () => {
    expect(periodKey("2024-05-01")).toBe("202405");
  });
});

describe("toUsdRows", () => {
  it("toUsdRows fiyatı dönemin fx'iyle böler; fx yoksa null bırakır", () => {
    const rows = [{ period: "2024-05-01", tramersiz: 300000, tramerli: undefined }];
    const fx = { "202405": 30 };
    expect(toUsdRows(rows, fx)).toEqual([{ period: "2024-05-01", tramersiz: 10000, tramerli: undefined }]);
    expect(toUsdRows([{ period: "2024-06-01", tramersiz: 300000 }], fx)[0].tramersiz).toBeNull();
  });

  it("tramerli fx varken böler, fx yoksa undefined kalır (tramersiz null olsa da)", () => {
    const fx = { "202405": 30 };
    expect(toUsdRows([{ period: "2024-05-01", tramersiz: 300000, tramerli: 270000 }], fx)).toEqual([
      { period: "2024-05-01", tramersiz: 10000, tramerli: 9000 },
    ]);
    expect(
      toUsdRows([{ period: "2024-06-01", tramersiz: 300000, tramerli: 270000 }], fx)[0].tramerli,
    ).toBeUndefined();
  });
});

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

  it("hides the ₺|$ toggle when fxByPeriod is absent or empty", () => {
    const { unmount } = render(<ValueChart history={history} />);
    expect(screen.queryByRole("button", { name: "$" })).toBeNull();
    unmount();
    render(<ValueChart history={history} fxByPeriod={{}} />);
    expect(screen.queryByRole("button", { name: "$" })).toBeNull();
  });

  it("shows the ₺|$ toggle when fxByPeriod is given and switches the table to USD", () => {
    render(<ValueChart history={history} fxByPeriod={{ "202401": 30, "202402": 30 }} />);
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.getByText(/1\.000\.000/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "$" }));
    expect(screen.queryByText(/1\.000\.000/)).toBeNull();
    expect(screen.getByText("$33.333")).toBeInTheDocument();
  });

  it("shows a gap (—) for months missing from fxByPeriod in USD view", () => {
    render(<ValueChart history={history} fxByPeriod={{ "202401": 30 }} />);
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    fireEvent.click(screen.getByRole("button", { name: "$" }));
    expect(screen.getByText("$33.333")).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(1);
  });
});
