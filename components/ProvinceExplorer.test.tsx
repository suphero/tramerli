import { render, screen, fireEvent, within } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ProvinceExplorer, type ProvinceRow } from "@/components/ProvinceExplorer";

const data: Record<string, number> = { TR100: 15000, TR310: 8000, TR510: 6000 };
const prevData: Record<string, number> = { TR100: 14000, TR310: 8200, TR510: 6000 };

// PROVINCES gibi ada göre tr-TR sıralı gelir (server hazırlar).
const rows: ProvinceRow[] = [
  { code: "TR510", name: "Ankara", slug: "ankara", value: 6000, mom: 0 },
  { code: "TR212", name: "Edirne", slug: "edirne", value: null, mom: null },
  { code: "TR100", name: "İstanbul", slug: "istanbul", value: 15000, mom: 0.0714 },
  { code: "TR310", name: "İzmir", slug: "izmir", value: 8000, mom: -0.0244 },
];

function renderExplorer() {
  return render(<ProvinceExplorer data={data} prevData={prevData} period={202605} rows={rows} />);
}

function bodyRowNames(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("tbody tr")).map(
    (tr) => tr.querySelector("td")?.textContent ?? ""
  );
}

describe("ProvinceExplorer", () => {
  it("renders every row as a link in the initial render (SSR HTML'inde 81 link kalır)", () => {
    renderExplorer();
    for (const r of rows) {
      expect(screen.getByRole("link", { name: r.name })).toHaveAttribute(
        "href",
        `/istatistikler/ikinci-el-devir/${r.slug}`
      );
    }
    // Değerler biçimli; eksik veri "—".
    const istanbulRow = screen.getByRole("link", { name: "İstanbul" }).closest("tr")!;
    expect(within(istanbulRow).getByText("15.000")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("+%7,14")).toBeInTheDocument();
    const edirneRow = screen.getByRole("link", { name: "Edirne" }).closest("tr")!;
    expect(within(edirneRow).getAllByText("—")).toHaveLength(2);
  });

  it("lazy-loads TurkeyMap via next/dynamic", async () => {
    renderExplorer();
    await screen.findByText(/81 ilin son ay devir haritası/);
  });

  it("typing filters rows (tr-TR case-insensitive); no match shows a single 'Sonuç yok' row; clearing restores all", () => {
    const { container } = renderExplorer();
    const input = screen.getByRole("searchbox", { name: "İl ara" });

    fireEvent.change(input, { target: { value: "ist" } });
    expect(bodyRowNames(container)).toEqual(["İstanbul"]);

    fireEvent.change(input, { target: { value: "xyz" } });
    expect(screen.getByText("Sonuç yok")).toBeInTheDocument();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1);

    fireEvent.change(input, { target: { value: "" } });
    expect(bodyRowNames(container)).toEqual(["Ankara", "Edirne", "İstanbul", "İzmir"]);
  });

  it("clicking 'Son ay' sorts by value desc (nulls last), second click reverses, aria-sort tracks", () => {
    const { container } = renderExplorer();
    const sonAyBtn = screen.getByRole("button", { name: "Son ay" });
    const sonAyTh = sonAyBtn.closest("th")!;

    fireEvent.click(sonAyBtn);
    expect(sonAyTh).toHaveAttribute("aria-sort", "descending");
    expect(bodyRowNames(container)).toEqual(["İstanbul", "İzmir", "Ankara", "Edirne"]);

    fireEvent.click(sonAyBtn);
    expect(sonAyTh).toHaveAttribute("aria-sort", "ascending");
    expect(bodyRowNames(container)).toEqual(["Ankara", "İzmir", "İstanbul", "Edirne"]);
  });

  it("clicking 'Değişim' sorts by MoM desc (nulls last)", () => {
    const { container } = renderExplorer();
    fireEvent.click(screen.getByRole("button", { name: "Değişim" }));
    expect(bodyRowNames(container)).toEqual(["İstanbul", "Ankara", "İzmir", "Edirne"]);
  });

  it("default sort is name asc (tr-TR) with aria-sort on the İl header; clicking İl reverses it", () => {
    const { container } = renderExplorer();
    const ilBtn = screen.getByRole("button", { name: "İl" });
    const ilTh = ilBtn.closest("th")!;

    expect(ilTh).toHaveAttribute("aria-sort", "ascending");
    expect(bodyRowNames(container)).toEqual(["Ankara", "Edirne", "İstanbul", "İzmir"]);

    fireEvent.click(ilBtn);
    expect(ilTh).toHaveAttribute("aria-sort", "descending");
    expect(bodyRowNames(container)).toEqual(["İzmir", "İstanbul", "Edirne", "Ankara"]);
  });

  it("sorting a different column clears aria-sort from the previous one", () => {
    renderExplorer();
    const ilTh = screen.getByRole("button", { name: "İl" }).closest("th")!;
    fireEvent.click(screen.getByRole("button", { name: "Son ay" }));
    expect(ilTh).not.toHaveAttribute("aria-sort");
  });
});

it("arama ASCII yazımla da bulur (izmir → İzmir, istanbul → İstanbul)", () => {
  renderExplorer();
  const input = screen.getByRole("searchbox", { name: "İl ara" });
  fireEvent.change(input, { target: { value: "izmir" } });
  expect(screen.getByRole("link", { name: /İzmir/ })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Ankara/ })).toBeNull();
  fireEvent.change(input, { target: { value: "istanbul" } });
  expect(screen.getByRole("link", { name: /İstanbul/ })).toBeInTheDocument();
});
