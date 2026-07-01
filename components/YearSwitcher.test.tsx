import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { YearSwitcher } from "@/components/YearSwitcher";

describe("YearSwitcher", () => {
  it("links other years (sorted desc) and marks the current one as a non-link", () => {
    render(
      <YearSwitcher
        years={[2023, 2025, 2024]}
        current={2024}
        hrefForYear={(y) => `/hesapla/${y}/tesla`}
      />,
    );
    expect(screen.getByRole("link", { name: "2025" })).toHaveAttribute("href", "/hesapla/2025/tesla");
    expect(screen.getByRole("link", { name: "2023" })).toHaveAttribute("href", "/hesapla/2023/tesla");
    // current year is shown but is NOT a link
    expect(screen.queryByRole("link", { name: "2024" })).toBeNull();
    expect(screen.getByText("2024")).toHaveAttribute("aria-current", "page");
  });

  it("renders nothing when there is 0 or 1 year", () => {
    const { container } = render(
      <YearSwitcher years={[2024]} current={2024} hrefForYear={(y) => `/x/${y}`} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
