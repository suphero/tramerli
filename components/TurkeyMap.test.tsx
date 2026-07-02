import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { TurkeyMap } from "@/components/TurkeyMap";
import { PROVINCE_PATHS } from "@/components/turkey-map-paths";

const data: Record<string, number> = { TR100: 15000, TR310: 8000, TR510: 6000 };
const prevData: Record<string, number> = { TR100: 14000, TR310: 8200, TR510: 6000 };

describe("TurkeyMap", () => {
  it("renders all 81 province paths with data-code", () => {
    const { container } = render(<TurkeyMap data={data} prevData={prevData} />);
    const paths = container.querySelectorAll("path[data-code]");
    expect(paths).toHaveLength(81);
    const codes = new Set(Array.from(paths).map((p) => p.getAttribute("data-code")));
    expect(codes.size).toBe(81);
    for (const p of PROVINCE_PATHS) {
      expect(codes.has(p.code)).toBe(true);
    }
  });

  it("has an aria-hidden svg root with a sr-only summary sentence before it", () => {
    const { container } = render(<TurkeyMap data={data} prevData={prevData} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByText("81 ilin son ay devir haritası; ayrıntılar aşağıdaki tabloda.")
    ).toHaveClass("sr-only");
  });

  it("clicking a path fills the selection card with name, value, and a link to the province page", () => {
    const { container } = render(<TurkeyMap data={data} prevData={prevData} />);
    const istanbulPath = container.querySelector('path[data-code="TR100"]')!;
    fireEvent.click(istanbulPath);

    expect(screen.getByText("İstanbul")).toBeInTheDocument();
    expect(screen.getByText("15.000")).toBeInTheDocument();
    expect(screen.getByText("+%7,14")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /İstanbul sayfası/ });
    expect(link).toHaveAttribute("href", "/istatistikler/ikinci-el-devir/istanbul");
  });

  it("a province missing from data shows 'veri yok' in the card but stays clickable", () => {
    const { container } = render(<TurkeyMap data={data} prevData={prevData} />);
    // TR212 (Edirne) isn't in `data`.
    const edirnePath = container.querySelector('path[data-code="TR212"]')!;
    fireEvent.click(edirnePath);
    expect(screen.getByText("Edirne")).toBeInTheDocument();
    expect(screen.getByText("Veri yok")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Edirne sayfası/ })).toBeInTheDocument();
  });

  it("hover previews the card without disturbing the click-selection; leaving reverts to selected", () => {
    const { container } = render(<TurkeyMap data={data} prevData={prevData} />);
    const istanbulPath = container.querySelector('path[data-code="TR100"]')!;
    const izmirPath = container.querySelector('path[data-code="TR310"]')!;

    fireEvent.click(istanbulPath);
    expect(screen.getByText("İstanbul")).toBeInTheDocument();

    fireEvent.mouseEnter(izmirPath);
    expect(screen.getByText("İzmir")).toBeInTheDocument();
    expect(screen.queryByText("İstanbul")).not.toBeInTheDocument();

    fireEvent.mouseLeave(izmirPath);
    expect(screen.getByText("İstanbul")).toBeInTheDocument();
    expect(screen.queryByText("İzmir")).not.toBeInTheDocument();
  });

  it("a second click on the already-selected province does not navigate away from the card view", () => {
    const { container } = render(<TurkeyMap data={data} prevData={prevData} />);
    const istanbulPath = container.querySelector('path[data-code="TR100"]')!;
    fireEvent.click(istanbulPath);
    fireEvent.click(istanbulPath);
    expect(screen.getByText("İstanbul")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /İstanbul sayfası/ })).toHaveLength(1);
  });

  it("mode switch toggles the root data-mode attribute and the legend labels", () => {
    const { container } = render(<TurkeyMap data={data} prevData={prevData} />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("data-mode", "mutlak");

    const legendBefore = screen.getByRole("list", { name: /lejant/i }).textContent;

    const degisimBtn = screen.getByRole("button", { name: "Aylık değişim" });
    fireEvent.click(degisimBtn);
    expect(degisimBtn).toHaveAttribute("aria-pressed", "true");
    expect(svg).toHaveAttribute("data-mode", "degisim");

    const legendAfter = screen.getByRole("list", { name: /lejant/i }).textContent;
    expect(legendAfter).not.toBe(legendBefore);
  });

  it("hides the mode switch and stays in mutlak mode when prevData is empty", () => {
    const { container } = render(<TurkeyMap data={data} prevData={{}} />);
    expect(screen.queryByRole("button", { name: "Aylık değişim" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Devir sayısı" })).toBeNull();
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("data-mode", "mutlak");
  });

  it("respects an initialMode of degisim when prevData is present", () => {
    const { container } = render(
      <TurkeyMap data={data} prevData={prevData} initialMode="degisim" />
    );
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("data-mode", "degisim");
    expect(screen.getByRole("button", { name: "Aylık değişim" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });
});
