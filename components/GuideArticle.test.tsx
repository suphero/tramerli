import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GuideArticle } from "@/components/GuideArticle";
import { getGuide } from "@/lib/guides";

describe("GuideArticle", () => {
  it("renders intro, a section heading, the CTA, a FAQ question and a related link", () => {
    const guide = getGuide("tramer-nedir")!;
    render(<GuideArticle guide={guide} />);
    expect(screen.getByText(guide.intro)).toBeInTheDocument();
    expect(screen.getByText(guide.sections[0].heading!)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ücretsiz hesapla/i })).toHaveAttribute("href", "/hesapla");
    expect(screen.getByText(guide.faq[0].question)).toBeInTheDocument();
    // related[0] = "tramer-sorgulama" → link to /rehber/tramer-sorgulama with that guide's h1
    const related = getGuide(guide.related[0])!;
    expect(screen.getByRole("link", { name: related.h1 })).toHaveAttribute(
      "href",
      `/rehber/${guide.related[0]}`
    );
  });
});
