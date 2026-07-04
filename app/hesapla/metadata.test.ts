// @vitest-environment node
import { describe, it, expect } from "vitest";
import { metadata } from "@/app/hesapla/layout";

describe("/hesapla metadata", () => {
  it("targets araç değeri hesaplama with tramer qualifier", () => {
    expect(metadata.title).toBe(
      "Araç Değeri Hesaplama — Tramer Etkili Güncel Değer | Tramerli"
    );
    expect(String(metadata.description)).toContain("güncel piyasa değerini");
  });

  it("og:url matches canonical and og image is present", () => {
    expect(metadata.alternates?.canonical).toBe("/hesapla");
    expect(metadata.openGraph?.url).toBe("/hesapla");
    expect((metadata.openGraph?.images as { url: string }[])[0].url).toBeTruthy();
  });
});
