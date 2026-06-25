import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { Breadcrumbs } from "./Breadcrumbs";

describe("Breadcrumbs", () => {
  it("renders links for all but the last crumb and a JSON-LD BreadcrumbList", () => {
    const { container } = render(
      <Breadcrumbs items={[
        { name: "Ana sayfa", href: "/" },
        { name: "2020", href: "/hesapla/2020" },
        { name: "BMW", href: "/hesapla/2020/bmw" },
        { name: "520i", href: "/hesapla/2020/bmw/520i" },
      ]} />,
    );
    expect(screen.getByRole("link", { name: "BMW" })).toHaveAttribute("href", "/hesapla/2020/bmw");
    // last crumb is current page → not a link
    expect(screen.queryByRole("link", { name: "520i" })).toBeNull();
    const ld = container.querySelector('script[type="application/ld+json"]');
    expect(ld?.textContent).toContain('"@type":"BreadcrumbList"');
    expect(ld?.textContent).toContain('"position":4');
  });
});
