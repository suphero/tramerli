import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { HubModelList } from "@/components/HubModelList";
import type { BrandModel } from "@/lib/catalog";

const models: BrandModel[] = [
  { code: 1, name: "Corolla", slug: "corolla", price: 1290000 },
  { code: 2, name: "Yaris", slug: "yaris", price: 850000 },
];

describe("HubModelList", () => {
  it("links each model to its leaf and shows its price", () => {
    render(<HubModelList year={2020} brandSlug="toyota" models={models} />);
    const link = screen.getByRole("link", { name: /Corolla/ });
    expect(link).toHaveAttribute("href", "/hesapla/2020/toyota/corolla");
    expect(screen.getByText(/1\.290\.000/)).toBeInTheDocument();
  });

  it("renders only the first 50 rows initially when the list is large", () => {
    const models = Array.from({ length: 120 }, (_, i) => ({
      code: i + 1,
      name: `M${i + 1}`,
      slug: `m-${i + 1}`,
      price: 1000 + i,
    }));
    render(<HubModelList year={2020} brandSlug="ford" models={models} />);
    const links = screen.getAllByRole("link");
    expect(links.length).toBe(50);
    expect(screen.getByRole("button", { name: /tümünü göster/i })).toBeInTheDocument();
  });
});
