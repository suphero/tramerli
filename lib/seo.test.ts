// @vitest-environment node
import { describe, it, expect } from "vitest";
import { pageMetadata, DEFAULT_OG_IMAGE } from "@/lib/seo";

// Ahrefs bulguları: "Open Graph URL not matching canonical" (og'siz sayfalar layout'un
// og:url'ünü miras alıyordu) ve "Open Graph tags incomplete" (openGraph set edip images
// vermeyen sayfalar dosya-konvansiyonu og:image'ı da kaybediyordu — Next openGraph'ı
// deep-merge etmez). Bu helper her sayfada canonical/og'yi tek kaynaktan üretir.
describe("pageMetadata", () => {
  it("derives canonical and og:url from the same path", () => {
    const md = pageMetadata({
      title: "Başlık | Tramerli",
      description: "Açıklama.",
      path: "/rehber/tramer-nedir",
    });
    expect(md.alternates?.canonical).toBe("/rehber/tramer-nedir");
    expect(md.openGraph?.url).toBe("/rehber/tramer-nedir");
  });

  it("always carries a complete og set: title, description, image, siteName, locale, type", () => {
    const md = pageMetadata({
      title: "Başlık | Tramerli",
      description: "Açıklama.",
      path: "/bul",
    });
    expect(md.openGraph?.title).toBe("Başlık | Tramerli");
    expect(md.openGraph?.description).toBe("Açıklama.");
    expect(md.openGraph?.siteName).toBe("Tramerli");
    expect(md.openGraph?.locale).toBe("tr_TR");
    const images = md.openGraph?.images as { url: string }[];
    expect(images[0].url).toBe(DEFAULT_OG_IMAGE);
    expect((md.twitter?.images as string[])[0]).toBe(DEFAULT_OG_IMAGE);
    expect((md.twitter as { card?: string })?.card).toBe("summary_large_image");
  });

  it("allows a page-specific og image (e.g. /api/og renders)", () => {
    const md = pageMetadata({
      title: "T",
      description: "D",
      path: "/hesapla/2020/bmw/320i",
      ogImage: "/api/og?year=2020&brand=bmw&model=320i",
    });
    const images = md.openGraph?.images as { url: string }[];
    expect(images[0].url).toBe("/api/og?year=2020&brand=bmw&model=320i");
    expect((md.twitter?.images as string[])[0]).toBe("/api/og?year=2020&brand=bmw&model=320i");
  });
});
