import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import Page, { generateMetadata } from "./page";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));

describe("rehber/[slug] page", () => {
  it("renders the H1, the article CTA and embeds Article + FAQPage JSON-LD", async () => {
    const ui = await Page({ params: Promise.resolve({ slug: "tramer-nedir" }) });
    const { container } = render(ui);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Tramer nedir?");
    expect(screen.getByRole("link", { name: /ücretsiz hesapla/i })).toHaveAttribute("href", "/hesapla");
    const ld = Array.from(container.querySelectorAll('script[type="application/ld+json"]'))
      .map((s) => s.innerHTML)
      .join("");
    expect(ld).toContain('"@type":"Article"');
    expect(ld).toContain('"@type":"FAQPage"');
  });

  it("generateMetadata returns the guide title and canonical", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ slug: "tramer-sorgulama" }) });
    expect(meta.title).toContain("Tramer Kaydı Nasıl Sorgulanır?");
    expect(meta.alternates?.canonical).toBe("/rehber/tramer-sorgulama");
    // Ahrefs: og set edilmeyince layout'un og:url'ü (ana sayfa) miras kalıyordu.
    expect(meta.openGraph?.url).toBe("/rehber/tramer-sorgulama");
    expect((meta.openGraph?.images as { url: string }[])[0].url).toBeTruthy();
  });

  it("calls notFound for an unknown slug", async () => {
    await expect(Page({ params: Promise.resolve({ slug: "yok" }) })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
