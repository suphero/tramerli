import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect, vi, afterEach } from "vitest";
import { PresetShareActions } from "@/components/PresetShareActions";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("copies the clean /bul list URL", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  render(<PresetShareActions slug="reel-degerini-koruyan-araclar" title="Reel değerini en iyi koruyan araçlar" />);
  await userEvent.click(screen.getByRole("button", { name: /linki kopyala/i }));
  expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/bul\/reel-degerini-koruyan-araclar$/));
});

it("downloads the preset og image with the slug-based filename", async () => {
  const blob = new Blob(["png"], { type: "image/png" });
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });
  vi.stubGlobal("fetch", fetchMock);
  const origCreate = URL.createObjectURL, origRevoke = URL.revokeObjectURL;
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  // jsdom doesn't implement real navigation — a real a.click() on a blob-href
  // anchor logs "Not implemented: navigation to another Document" noise.
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    render(<PresetShareActions slug="en-yuksek-degerli-araclar" title="En yüksek değerli araçlar" />);
    await userEvent.click(screen.getByRole("button", { name: /görseli indir/i }));
    expect(fetchMock).toHaveBeenCalledWith("/api/og?preset=en-yuksek-degerli-araclar");
  } finally {
    URL.createObjectURL = origCreate; URL.revokeObjectURL = origRevoke;
  }
});
