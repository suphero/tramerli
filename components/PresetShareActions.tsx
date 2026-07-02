"use client";

import { ShareActionsBase } from "@/components/ShareActions";
import { trackShareList } from "@/lib/analytics";

/** Finder liste varyantı: temiz /bul URL'i + preset og görseli. */
export function PresetShareActions({ slug, title }: { slug: string; title: string }) {
  return (
    <ShareActionsBase
      sharePath={`/bul/${slug}`}
      ogPath={`/api/og?preset=${slug}`}
      fileName={`tramerli-${slug}.png`}
      shareTitle={`${title} — Tramerli`}
      onTrack={(k) => trackShareList(k, slug)}
    />
  );
}
