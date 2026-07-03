import { render, screen, fireEvent, within } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ProvinceExplorer, type ProvinceRow } from "@/components/ProvinceExplorer";
import type { Snap } from "@/components/TurkeyMap";

const devir: Snap = {
  data: { TR100: 15000, TR310: 8000, TR510: 6000 },
  prevData: { TR100: 14000, TR310: 8200, TR510: 6000 },
  period: 202605,
};
const kayit: Snap = {
  data: { TR100: 5000, TR510: 3200 },
  prevData: {},
  period: 202605,
};
const park: Snap = {
  data: { TR100: 58000, TR510: 24000 },
  prevData: {},
  period: 202605,
};

// PROVINCES gibi ada göre tr-TR sıralı gelir (server hazırlar).
const rows: ProvinceRow[] = [
  { code: "TR510", name: "Ankara", slug: "ankara", value: 6000, mom: 0, kayit: 3200, likidite: 6000 / 24000 },
  { code: "TR212", name: "Edirne", slug: "edirne", value: null, mom: null, kayit: null, likidite: null },
  {
    code: "TR100",
    name: "İstanbul",
    slug: "istanbul",
    value: 15000,
    mom: 0.0714,
    kayit: 5000,
    likidite: 15000 / 58000,
  },
  { code: "TR310", name: "İzmir", slug: "izmir", value: 8000, mom: -0.0244, kayit: null, likidite: null },
];

function renderExplorer() {
  return render(<ProvinceExplorer metrics={{ devir, kayit, park }} rows={rows} />);
}

function bodyRowNames(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("tbody tr")).map(
    (tr) => tr.querySelector("td")?.textContent ?? ""
  );
}

// TurkeyMap'in birincil metrik seçicisi de "Devir"/"Kayıt"/"Likidite" adında
// butonlar render eder (kayit+park verildiğinde) — tablo kolon başlıklarıyla
// AYNI erişilebilir isim. Sıralama butonlarını bulurken <table>'a scope etmek
// bu adaş çakışmasını çözer (mevcut "İl"/"Değişim" adaş değil, scope'suz kalabilir).
function tableScope(container: HTMLElement) {
  return within(container.querySelector("table")!);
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
    // Değerler biçimli; eksik veri "—". İstanbul'da beş kolon da dolu.
    const istanbulRow = screen.getByRole("link", { name: "İstanbul" }).closest("tr")!;
    expect(within(istanbulRow).getByText("15.000")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("+%7,14")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("5.000")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("%25,9")).toBeInTheDocument();
    // Edirne'de veri yok — Devir, Değişim, Kayıt, Likidite dördü de "—".
    const edirneRow = screen.getByRole("link", { name: "Edirne" }).closest("tr")!;
    expect(within(edirneRow).getAllByText("—")).toHaveLength(4);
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

  it("clicking 'Devir' sorts by value desc (nulls last), second click reverses, aria-sort tracks", () => {
    const { container } = renderExplorer();
    const devirBtn = tableScope(container).getByRole("button", { name: "Devire göre sırala" });
    const devirTh = devirBtn.closest("th")!;

    fireEvent.click(devirBtn);
    expect(devirTh).toHaveAttribute("aria-sort", "descending");
    expect(bodyRowNames(container)).toEqual(["İstanbul", "İzmir", "Ankara", "Edirne"]);

    fireEvent.click(devirBtn);
    expect(devirTh).toHaveAttribute("aria-sort", "ascending");
    expect(bodyRowNames(container)).toEqual(["Ankara", "İzmir", "İstanbul", "Edirne"]);
  });

  it("clicking 'Değişim' sorts by MoM desc (nulls last)", () => {
    const { container } = renderExplorer();
    fireEvent.click(screen.getByRole("button", { name: "Değişime göre sırala" }));
    expect(bodyRowNames(container)).toEqual(["İstanbul", "Ankara", "İzmir", "Edirne"]);
  });

  it("clicking 'Kayıt' sorts by kayit desc (nulls last), second click reverses", () => {
    const { container } = renderExplorer();
    const kayitBtn = tableScope(container).getByRole("button", { name: "Kayıt kolonuna göre sırala" });
    const kayitTh = kayitBtn.closest("th")!;

    fireEvent.click(kayitBtn);
    expect(kayitTh).toHaveAttribute("aria-sort", "descending");
    expect(bodyRowNames(container)).toEqual(["İstanbul", "Ankara", "Edirne", "İzmir"]);

    fireEvent.click(kayitBtn);
    expect(kayitTh).toHaveAttribute("aria-sort", "ascending");
    expect(bodyRowNames(container)).toEqual(["Ankara", "İstanbul", "Edirne", "İzmir"]);
  });

  it("clicking 'Likidite' sorts by likidite desc (nulls last), second click reverses", () => {
    const { container } = renderExplorer();
    const likiditeBtn = tableScope(container).getByRole("button", { name: "Likiditeye göre sırala" });
    const likiditeTh = likiditeBtn.closest("th")!;

    fireEvent.click(likiditeBtn);
    expect(likiditeTh).toHaveAttribute("aria-sort", "descending");
    expect(bodyRowNames(container)).toEqual(["İstanbul", "Ankara", "Edirne", "İzmir"]);

    fireEvent.click(likiditeBtn);
    expect(likiditeTh).toHaveAttribute("aria-sort", "ascending");
    expect(bodyRowNames(container)).toEqual(["Ankara", "İstanbul", "Edirne", "İzmir"]);
  });

  it("default sort is name asc (tr-TR) with aria-sort on the İl header; clicking İl reverses it", () => {
    const { container } = renderExplorer();
    const ilBtn = screen.getByRole("button", { name: "İl adına göre sırala" });
    const ilTh = ilBtn.closest("th")!;

    expect(ilTh).toHaveAttribute("aria-sort", "ascending");
    expect(bodyRowNames(container)).toEqual(["Ankara", "Edirne", "İstanbul", "İzmir"]);

    fireEvent.click(ilBtn);
    expect(ilTh).toHaveAttribute("aria-sort", "descending");
    expect(bodyRowNames(container)).toEqual(["İzmir", "İstanbul", "Edirne", "Ankara"]);
  });

  it("sorting a different column clears aria-sort from the previous one", () => {
    const { container } = renderExplorer();
    const ilTh = screen.getByRole("button", { name: "İl adına göre sırala" }).closest("th")!;
    fireEvent.click(tableScope(container).getByRole("button", { name: "Devire göre sırala" }));
    expect(ilTh).not.toHaveAttribute("aria-sort");
  });

  it("tablo kapsayıcısına overflow-x-auto uygulanır (mobilde gövde yatay kaydırmaz)", () => {
    const { container } = renderExplorer();
    const table = container.querySelector("table")!;
    const wrapper = table.parentElement!;
    expect(wrapper.className).toContain("overflow-x-auto");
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

describe("ProvinceExplorer — kayıt/park verisi yokken degrade", () => {
  const rowsWithoutKayitPark: ProvinceRow[] = rows.map((r) => ({ ...r, kayit: null, likidite: null }));

  it("Kayıt ve Likidite kolon başlıkları yine görünür; hücreler '—'", () => {
    render(<ProvinceExplorer metrics={{ devir }} rows={rowsWithoutKayitPark} />);

    expect(screen.getByRole("button", { name: "Kayıt kolonuna göre sırala" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Likiditeye göre sırala" })).toBeInTheDocument();

    const istanbulRow = screen.getByRole("link", { name: "İstanbul" }).closest("tr")!;
    // Devir + Değişim dolu, Kayıt + Likidite "—".
    expect(within(istanbulRow).getByText("15.000")).toBeInTheDocument();
    expect(within(istanbulRow).getAllByText("—")).toHaveLength(2);
  });
});
