import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect, vi, afterEach } from "vitest";
import { ShareActions } from "@/components/ShareActions";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const props = {
  year: 2020, brandSlug: "alfa-romeo", modelSlug: "giulia-2-0",
  brandName: "ALFA ROMEO", modelName: "GIULIA 2.0",
  tramers: [{ date: "2024-01-01", amount: 50000 }],
};

it("icons variant renders icon-only buttons with Turkish aria-labels", () => {
  render(<ShareActions {...props} variant="icons" />);
  expect(screen.getByRole("button", { name: "Linki kopyala" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Görseli indir" })).toBeInTheDocument();
  // metin görünmez (ikon-only): buton içinde 'Linki kopyala' text node'u yok
  expect(screen.queryByText("Linki kopyala")).toBeNull();
});

it("copy still works and flips to check state", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  render(<ShareActions {...props} variant="icons" />);
  await userEvent.click(screen.getByRole("button", { name: "Linki kopyala" }));
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/hesapla/2020/alfa-romeo/giulia-2-0?t="));
  expect(await screen.findByRole("button", { name: "Kopyalandı" })).toBeInTheDocument();
});

it("download failure is announced to screen readers (sr-only, aria-live)", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  render(<ShareActions {...props} variant="icons" />);
  await userEvent.click(screen.getByRole("button", { name: "Görseli indir" }));
  expect(await screen.findByText(/görsel alınamadı/i)).toBeInTheDocument();
});
