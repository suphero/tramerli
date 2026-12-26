import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect, vi, afterEach } from "vitest";
import { ShareActions } from "@/components/ShareActions";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const props = {
  year: 2020, brandSlug: "alfa-romeo", modelSlug: "giulia-2-0",
  brandName: "ALFA ROMEO", modelName: "GIULIA 2.0",
  tramers: [{ date: "2024-01-15", amount: 50000 }],
};

it("marks a share link without tramers, so that its preview shows the priced image", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  render(<ShareActions {...props} tramers={[]} />);
  await userEvent.click(screen.getByRole("button", { name: /linki kopyala/i }));
  expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/hesapla\/2020\/alfa-romeo\/giulia-2-0\?paylas=1$/));
});

it("copies the share link (with t params) to the clipboard", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  render(<ShareActions {...props} />);
  await userEvent.click(screen.getByRole("button", { name: /linki kopyala/i }));
  expect(writeText).toHaveBeenCalledWith(
    expect.stringContaining("/hesapla/2020/alfa-romeo/giulia-2-0?t=2024-01-15%3A50000")
  );
  expect(await screen.findByText(/kopyalandı/i)).toBeInTheDocument();
});

it("falls back to prompt when execCommand('copy') fails without throwing", async () => {
  // Clipboard API absent → navigator.clipboard.writeText throws, driving the
  // legacy execCommand fallback; execCommand itself returns false on failure
  // instead of throwing, so the code must check its return value.
  Object.assign(navigator, { clipboard: undefined });
  const originalExecCommand = document.execCommand;
  document.execCommand = vi.fn().mockReturnValue(false);
  const promptSpy = vi.spyOn(window, "prompt").mockReturnValue(null);
  try {
    render(<ShareActions {...props} />);
    await userEvent.click(screen.getByRole("button", { name: /linki kopyala/i }));
    expect(document.execCommand).toHaveBeenCalledWith("copy");
    expect(promptSpy).toHaveBeenCalledWith(
      "Bağlantıyı kopyalayın:",
      expect.stringContaining("/hesapla/2020/alfa-romeo/giulia-2-0?t=2024-01-15%3A50000")
    );
  } finally {
    document.execCommand = originalExecCommand;
    promptSpy.mockRestore();
  }
});

it("download fetches the og image with t params", async () => {
  const blob = new Blob(["png"], { type: "image/png" });
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });
  vi.stubGlobal("fetch", fetchMock);
  // Object.assign(URL, {...}) mutates the real URL constructor in place, so a
  // vi.stubGlobal("URL", ...) wrapping it stubs the global with the *same*
  // object reference — unstubAllGlobals can't tell it apart from the original
  // and never restores it. Save/restore the two methods explicitly instead
  // (jsdom doesn't define either by default, so the originals are undefined).
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  // jsdom doesn't implement real navigation — a real a.click() on a blob-href
  // anchor logs "Not implemented: navigation to another Document" noise.
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    render(<ShareActions {...props} />);
    await userEvent.click(screen.getByRole("button", { name: /görseli indir/i }));
    expect(fetchMock).toHaveBeenCalledWith("/api/og?year=2020&brand=alfa-romeo&model=giulia-2-0&t=2024-01-15%3A50000");
  } finally {
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
  }
});

it("failed download shows a retry warning instead of breaking", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  render(<ShareActions {...props} />);
  await userEvent.click(screen.getByRole("button", { name: /görseli indir/i }));
  expect(await screen.findByText(/görsel alınamadı/i)).toBeInTheDocument();
});

it("native share button hidden when navigator.canShare is unavailable", () => {
  render(<ShareActions {...props} />);
  expect(screen.queryByRole("button", { name: /^paylaş/i })).toBeNull();
});
