import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import Page from "@/app/bul/page";
import { FINDER_PRESETS } from "@/lib/presets";

describe("bul hub", () => {
  it("lists every preset with a link to its page", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: /Araç Bulucu/i })).toBeInTheDocument();
    for (const p of FINDER_PRESETS) {
      const link = screen.getByRole("link", {
        name: new RegExp(p.menuTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      });
      expect(link).toHaveAttribute("href", `/bul/${p.slug}`);
    }
  });
});
