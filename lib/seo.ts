import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

// app/opengraph-image.png dosya konvansiyonunun servis edildiği yol. Next,
// openGraph alanı set edilen sayfalarda bu görseli MİRAS BIRAKMAZ (openGraph
// deep-merge edilmez); o yüzden helper görseli her sayfada açıkça taşır.
export const DEFAULT_OG_IMAGE = "/opengraph-image.png";

/**
 * Sayfa metadata'sını tek kaynaktan üretir: canonical ve og:url aynı path'ten
 * gelir, og seti (title/description/image/siteName/locale/type) her zaman
 * eksiksizdir. Ahrefs'in "Open Graph URL not matching canonical" ve "Open
 * Graph tags incomplete" bulgularının sınıf çözümü — yeni sayfalar da bunu
 * kullandığı sürece bu iki hata yeniden oluşamaz.
 *
 * Path'ler relative verilir; mutlak URL'e çevirmeyi layout'taki metadataBase
 * yapar (bkz. app/layout.tsx).
 */
export function pageMetadata({
  title,
  description,
  path,
  ogImage = DEFAULT_OG_IMAGE,
}: {
  title: string;
  description: string;
  /** Canonical path, ör. "/rehber/tramer-nedir" (query'siz, temiz). */
  path: string;
  /** Sayfaya özel og görseli, ör. "/api/og?year=…" — verilmezse site geneli görsel. */
  ogImage?: string;
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: "tr_TR",
      type: "website",
      images: [{ url: ogImage, width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", images: [ogImage] },
  };
}
