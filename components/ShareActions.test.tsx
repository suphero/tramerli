import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect, vi, afterEach } from "vitest";
import { ShareActions } from "@/components/ShareActions";

afterEach(() => {
  vi.unstubAllGlobals();
});

const props = {
  year: 2020, brandSlug: "alfa-romeo", modelSlug: "giulia-2-0",
  brandName: "ALFA ROMEO", modelName: "GIULIA 2.0",
  tramers: [{ date: "2024-01-15", amount: 50000 }],
};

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

it("download fetches the og image with t params", async () => {
  const blob = new Blob(["png"], { type: "image/png" });
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() }));
  render(<ShareActions {...props} />);
  await userEvent.click(screen.getByRole("button", { name: /görseli indir/i }));
  expect(fetchMock).toHaveBeenCalledWith("/api/og?year=2020&brand=alfa-romeo&model=giulia-2-0&t=2024-01-15%3A50000");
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
