import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { HubModelList, HubPagination } from "@/components/HubModelList";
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

  // Eski tasarım 50. satırdan sonrasını client-side "Tümünü göster" butonuna
  // saklıyordu — crawler o linkleri göremediği için modeller orphan kalıyordu.
  // Yeni sözleşme: verilen HER model ilk HTML'de düz <a> olarak render edilir;
  // dilimleme sayfanın işidir (PAGE_SIZE, bkz. brand hub page).
  it("renders every given model as a crawlable link — no client-side expander", () => {
    const many = Array.from({ length: 120 }, (_, i) => ({
      code: i + 1,
      name: `M${i + 1}`,
      slug: `m-${i + 1}`,
      price: 1000 + i,
    }));
    render(<HubModelList year={2020} brandSlug="ford" models={many} />);
    expect(screen.getAllByRole("link").length).toBe(120);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("HubPagination", () => {
  it("renders nothing for a single page", () => {
    const { container } = render(<HubPagination basePath="/hesapla/2020/bmw" current={1} total={1} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("links other pages with ?sayfa= and page 1 with the clean base URL", () => {
    render(<HubPagination basePath="/hesapla/2020/bmw" current={2} total={3} />);
    expect(screen.getByRole("link", { name: "1" })).toHaveAttribute("href", "/hesapla/2020/bmw");
    expect(screen.getByRole("link", { name: "3" })).toHaveAttribute("href", "/hesapla/2020/bmw?sayfa=3");
    // Mevcut sayfa link değil — aria-current ile işaretli span.
    expect(screen.queryByRole("link", { name: "2" })).not.toBeInTheDocument();
    expect(screen.getByText("2")).toHaveAttribute("aria-current", "page");
  });
});
