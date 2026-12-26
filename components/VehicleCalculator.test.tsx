import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";

vi.mock("@/lib/api", async (orig) => {
  const actual = await orig<typeof import("@/lib/api")>();
  return {
    ...actual,
    calculate: vi.fn(async () => ({
      current_price: 1650000, total_ratio: 0, current_tramer: 0,
      value_with_tramer: 1650000, price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
    })),
    getPriceHistory: vi.fn(async () => []),
  };
});

import { VehicleCalculator } from "./VehicleCalculator";
import { calculate, type CalcResult } from "@/lib/api";

it("auto-calculates for the fixed car using its codes on mount", async () => {
  render(<VehicleCalculator year={2020} brand={{ code: 3, name: "BMW", slug: "bmw" }} model={{ code: 520, name: "520I", slug: "520i" }} />);
  await waitFor(() => expect(calculate).toHaveBeenCalledWith(
    expect.objectContaining({ brand_code: 3, model_code: 520, year: 2020 })));
});

it("shows the fixed vehicle's name and a 'değiştir' link to the selection page", async () => {
  render(<VehicleCalculator year={2020} brand={{ code: 3, name: "BMW", slug: "bmw" }} model={{ code: 520, name: "520I", slug: "520i" }} />);
  expect(screen.getByText(/2020 BMW 520I/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /değiştir/i })).toHaveAttribute("href", "/hesapla");
  // Mount'ta debounce'lu auto-calc (useTramerCalculation) async setState yapıyor — act
  // içinde boşalt (aksi halde "not wrapped in act" uyarısı). Sonucu test etmiyoruz,
  // yalnız bekleyen güncellemeyi settle ediyoruz.
  await waitFor(() => expect(calculate).toHaveBeenCalled());
});

it("shows icon-only share buttons next to the vehicle title, not the old labeled buttons", async () => {
  render(<VehicleCalculator year={2020} brand={{ code: 3, name: "BMW", slug: "bmw" }} model={{ code: 520, name: "520I", slug: "520i" }} />);
  expect(screen.getByRole("button", { name: "Linki kopyala" })).toBeInTheDocument();
  expect(screen.queryByText("Linki kopyala")).toBeNull();
  await waitFor(() => expect(calculate).toHaveBeenCalled());
});

it("keeps the share key in the address, so that a copied address still previews the priced image", async () => {
  window.history.replaceState(null, "", "/hesapla/2020/bmw/520i?paylas=1");
  render(<VehicleCalculator year={2020} brand={{ code: 3, name: "BMW", slug: "bmw" }} model={{ code: 520, name: "520I", slug: "520i" }} />);
  expect(window.location.search).toBe("?paylas=1");
  await waitFor(() => expect(calculate).toHaveBeenCalled());
  window.history.replaceState(null, "", "/");
});

const history = [
  { period: "2024-01-01", price: 1000000, valid_from: "2024-01-01", valid_to: "2024-02-01" },
  { period: "2024-02-01", price: 900000, valid_from: "2024-02-01", valid_to: "2024-03-01" },
];

describe("VehicleCalculator value chart", () => {
  it("renders the price-history table from the priceHistory prop", () => {
    render(
      <VehicleCalculator
        year={2024}
        brand={{ code: 3, name: "ALFA", slug: "alfa" }}
        model={{ code: 143, name: "147", slug: "147" }}
        priceHistory={history}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /detay göster/i }));
    expect(screen.getByText(/Ocak 2024/i)).toBeInTheDocument();
    expect(screen.getByText(/Şubat 2024/i)).toBeInTheDocument();
  });

  it("renders the ChartSwitcher segmented buttons when yearPrices has 2+ points", () => {
    render(
      <VehicleCalculator
        year={2024}
        brand={{ code: 3, name: "ALFA", slug: "alfa" }}
        model={{ code: 143, name: "147", slug: "147" }}
        priceHistory={history}
        yearPrices={[
          { year: 2023, price: 950000 },
          { year: 2024, price: 900000 },
        ]}
      />,
    );
    expect(screen.getByRole("button", { name: /araç değer değişimi/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /yaşa göre değer/i })).toBeInTheDocument();
  });
});

const brand = { code: 3, name: "ALFA", slug: "alfa-romeo" };
const model = { code: 143, name: "Giulia", slug: "giulia" };

it("initialTramers seed the tramer rows and the share URL", async () => {
  render(<VehicleCalculator year={2020} brand={brand} model={model} priceHistory={[]}
    initialTramers={[{ date: "2024-01-01", amount: 50000 }]} />);
  expect(screen.getByLabelText("Tutar")).toHaveValue(50000);
  // replaceState effect runs synchronously with render() (RTL wraps in act()).
  expect(window.location.search).toContain("t=2024-01-01%3A50000");
  // Mount'ta debounce'lu auto-calc'in async setState'ini act içinde settle et.
  await waitFor(() => expect(calculate).toHaveBeenCalled());
});

describe("initialResult", () => {
  const initialResult: CalcResult = {
    current_price: 900000, total_ratio: 0.1, current_tramer: 90000, value_with_tramer: 810000,
    price_valid_from: "2026-06-01", price_valid_to: "2026-07-01", warnings: null,
  };
  const pastDebounce = () => act(() => new Promise<void>((r) => setTimeout(r, 450)));

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-TEST");
    window.dataLayer = [];
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    delete window.dataLayer;
  });

  it("fiyatı ilk çizimde gösterir, istek atmaz; 'hesapla' olayı bir kez gider", async () => {
    render(<VehicleCalculator year={2020} brand={brand} model={model} priceHistory={history} fxByPeriod={{ "202401": 30 }}
      initialTramers={[{ date: "2024-01-01", amount: 50000 }]} initialResult={initialResult} />);
    expect(screen.getByText("₺810.000")).toBeInTheDocument();
    await pastDebounce();
    expect(calculate).not.toHaveBeenCalled();
    expect(window.dataLayer).toHaveLength(1);
  });

  it("tramersiz açılışta istek de olay da yok", async () => {
    render(<VehicleCalculator year={2020} brand={brand} model={model} priceHistory={history} fxByPeriod={{ "202401": 30 }}
      initialResult={initialResult} />);
    await pastDebounce();
    expect(calculate).not.toHaveBeenCalled();
    expect(window.dataLayer).toHaveLength(0);
  });

  // Satırlar yalnızca ay/yıl tutar: ayın 15'i 1'ine düşer ve sonuç artık başka bir girdiye aittir.
  it("satırlara birebir taşınamayan kayıtta initialResult yerine yeniden hesaplar, tek olay gider", async () => {
    render(<VehicleCalculator year={2020} brand={brand} model={model} priceHistory={history} fxByPeriod={{ "202401": 30 }}
      initialTramers={[{ date: "2024-01-15", amount: 50000 }]} initialResult={initialResult} />);
    await pastDebounce();
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(calculate).toHaveBeenCalledWith(
      expect.objectContaining({ tramers: [{ date: "2024-01-01", amount: 50000 }] }));
    expect(window.dataLayer).toHaveLength(1);
  });
});
