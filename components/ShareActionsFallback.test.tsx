import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect, vi, afterEach } from "vitest";
import { ShareActions } from "@/components/ShareActions";

// Pano geri düşme zinciri: navigator.clipboard → document.execCommand("copy")
// → window.prompt. Bu dosya zinciri kendi başına, uçtan uca kapsıyor.
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const props = {
  year: 2020, brandSlug: "alfa-romeo", modelSlug: "giulia-2-0",
  brandName: "ALFA ROMEO", modelName: "GIULIA 2.0",
  tramers: [{ date: "2024-01-01", amount: 50000 }],
};

it("navigator.clipboard yok → document.execCommand('copy') çağrılır ve buton 'Kopyalandı' durumuna döner", async () => {
  Object.assign(navigator, { clipboard: undefined });
  const originalExecCommand = document.execCommand;
  document.execCommand = vi.fn().mockReturnValue(true);
  try {
    render(<ShareActions {...props} variant="icons" />);
    await userEvent.click(screen.getByRole("button", { name: "Linki kopyala" }));
    expect(document.execCommand).toHaveBeenCalledWith("copy");
    expect(await screen.findByRole("button", { name: "Kopyalandı" })).toBeInTheDocument();
  } finally {
    document.execCommand = originalExecCommand;
  }
});

it("clipboard yok ve execCommand fırlatıyor → window.prompt paylaşım URL'siyle çağrılır", async () => {
  Object.assign(navigator, { clipboard: undefined });
  const originalExecCommand = document.execCommand;
  document.execCommand = vi.fn().mockImplementation(() => {
    throw new Error("execCommand desteklenmiyor");
  });
  const promptSpy = vi.spyOn(window, "prompt").mockReturnValue(null);
  try {
    render(<ShareActions {...props} variant="icons" />);
    await userEvent.click(screen.getByRole("button", { name: "Linki kopyala" }));
    expect(promptSpy).toHaveBeenCalledWith(
      "Bağlantıyı kopyalayın:",
      expect.stringContaining("/hesapla/2020/alfa-romeo/giulia-2-0?t=2024-01-01%3A50000")
    );
  } finally {
    document.execCommand = originalExecCommand;
    promptSpy.mockRestore();
  }
});
