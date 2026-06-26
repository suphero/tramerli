import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import Page from "@/app/rehber/page";
import { GUIDES } from "@/lib/guides";

describe("rehber hub", () => {
  it("lists every guide with a link to its page", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: /rehber/i })).toBeInTheDocument();
    for (const g of GUIDES) {
      const link = screen.getByRole("link", { name: g.h1 });
      expect(link).toHaveAttribute("href", `/rehber/${g.slug}`);
    }
  });
});
