import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { TurkeyMap, type Snap } from "@/components/TurkeyMap";
import { PROVINCE_PATHS } from "@/components/turkey-map-paths";

const devir: Snap = {
  data: { TR100: 15000, TR310: 8000, TR510: 6000 },
  prevData: { TR100: 14000, TR310: 8200, TR510: 6000 },
  period: 202605,
};

describe("TurkeyMap", () => {
  it("renders all 81 province paths with data-code", () => {
    const { container } = render(<TurkeyMap metrics={{ devir }} />);
    const paths = container.querySelectorAll("path[data-code]");
    expect(paths).toHaveLength(81);
    const codes = new Set(Array.from(paths).map((p) => p.getAttribute("data-code")));
    expect(codes.size).toBe(81);
    for (const p of PROVINCE_PATHS) {
      expect(codes.has(p.code)).toBe(true);
    }
  });

  it("has an aria-hidden svg root with a sr-only summary sentence before it", () => {
    const { container } = render(<TurkeyMap metrics={{ devir }} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByText("81 ilin son ay devir haritası; ayrıntılar aşağıdaki tabloda.")
    ).toHaveClass("sr-only");
  });

  it("clicking a path fills the selection card with name, value, and a link to the province page", () => {
    const { container } = render(<TurkeyMap metrics={{ devir }} />);
    const istanbulPath = container.querySelector('path[data-code="TR100"]')!;
    fireEvent.click(istanbulPath);

    expect(screen.getByText("İstanbul")).toBeInTheDocument();
    expect(screen.getByText("15.000")).toBeInTheDocument();
    expect(screen.getByText("+%7,14")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /İstanbul sayfası/ });
    expect(link).toHaveAttribute("href", "/istatistikler/ikinci-el-devir/istanbul");
  });

  it("a province missing from data shows 'veri yok' in the card but stays clickable", () => {
    const { container } = render(<TurkeyMap metrics={{ devir }} />);
    // TR212 (Edirne) isn't in `devir.data`.
    const edirnePath = container.querySelector('path[data-code="TR212"]')!;
    fireEvent.click(edirnePath);
    expect(screen.getByText("Edirne")).toBeInTheDocument();
    expect(screen.getByText("Veri yok")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Edirne sayfası/ })).toBeInTheDocument();
  });

  it("hover previews the card without disturbing the click-selection; leaving reverts to selected", () => {
    const { container } = render(<TurkeyMap metrics={{ devir }} />);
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
    const { container } = render(<TurkeyMap metrics={{ devir }} />);
    const istanbulPath = container.querySelector('path[data-code="TR100"]')!;
    fireEvent.click(istanbulPath);
    fireEvent.click(istanbulPath);
    expect(screen.getByText("İstanbul")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /İstanbul sayfası/ })).toHaveLength(1);
  });

  it("secondary view switch toggles the svg's data-mode attribute and the legend labels", () => {
    const { container } = render(<TurkeyMap metrics={{ devir }} />);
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

  it("hides the secondary view switch and stays in mutlak mode when the metric has no prevData", () => {
    const { container } = render(<TurkeyMap metrics={{ devir: { ...devir, prevData: {} } }} />);
    expect(screen.queryByRole("button", { name: "Aylık değişim" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sayı" })).toBeNull();
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("data-mode", "mutlak");
  });

  it("shows a period stamp (formatPeriod of the active metric's period) under the switches", () => {
    render(<TurkeyMap metrics={{ devir }} />);
    expect(screen.getByText("Mayıs 2026")).toBeInTheDocument();
  });
});

describe("TurkeyMap — birincil metrik seçici görünürlüğü", () => {
  const kayit: Snap = {
    data: { TR100: 5000, TR310: 3000, TR510: 2000 },
    prevData: { TR100: 4800, TR310: 3100, TR510: 2000 },
    period: 202604,
  };
  const parkSameMonth: Snap = {
    data: { TR100: 58000, TR310: 32000 },
    prevData: {},
    period: devir.period,
  };
  const parkOtherMonth: Snap = {
    data: { TR100: 58000, TR310: 32000 },
    prevData: {},
    period: 202603,
  };

  it("yalnız devir varsa buton çubuğu hiç render edilmez (tek-mod davranışı)", () => {
    render(<TurkeyMap metrics={{ devir }} />);
    expect(screen.queryByRole("button", { name: "Devir" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Kayıt" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Likidite" })).toBeNull();
  });

  it("devir+kayit varsa yalnız Devir ve Kayıt butonları görünür, Likidite yok", () => {
    render(<TurkeyMap metrics={{ devir, kayit }} />);
    expect(screen.getByRole("button", { name: "Devir" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kayıt" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Likidite" })).toBeNull();
  });

  it("devir+kayit+park (aynı dönem) varsa üç buton da görünür", () => {
    render(<TurkeyMap metrics={{ devir, kayit, park: parkSameMonth }} />);
    expect(screen.getByRole("button", { name: "Devir" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kayıt" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Likidite" })).toBeInTheDocument();
  });

  it("park farklı dönemdeyse Likidite butonu görünmez (Devir/Kayıt yine görünür)", () => {
    render(<TurkeyMap metrics={{ devir, kayit, park: parkOtherMonth }} />);
    expect(screen.getByRole("button", { name: "Devir" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kayıt" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Likidite" })).toBeNull();
  });
});

describe("TurkeyMap — likidite", () => {
  const kayit: Snap = {
    data: { TR100: 5000, TR310: 3000 },
    prevData: {},
    period: devir.period,
  };
  const park: Snap = {
    // TR510 (Ankara) is intentionally missing — devir has it, park doesn't.
    data: { TR100: 58000, TR310: 32000 },
    prevData: {},
    period: devir.period,
  };

  function renderLikidite() {
    return render(
      <TurkeyMap metrics={{ devir, kayit, park }} initialMetric="likidite" />
    );
  }

  it("değeri devir/park oranından hesaplar ve seçim kartında aylık devir oranını gösterir", () => {
    const { container } = renderLikidite();
    const istanbulPath = container.querySelector('path[data-code="TR100"]')!;
    fireEvent.click(istanbulPath);
    expect(screen.getByText("İstanbul")).toBeInTheDocument();
    // 15000 / 58000 = %25,9 (formatPercent, 1 decimal).
    expect(screen.getByText("Aylık devir oranı %25,9 (devir ÷ park)")).toBeInTheDocument();
  });

  it("park verisi olmayan il (Ankara) 'Veri yok' gösterir", () => {
    const { container } = renderLikidite();
    const ankaraPath = container.querySelector('path[data-code="TR510"]')!;
    fireEvent.click(ankaraPath);
    expect(screen.getByText("Ankara")).toBeInTheDocument();
    expect(screen.getByText("Veri yok")).toBeInTheDocument();
  });

  it("ikincil (Sayı / Aylık değişim) toggle likidite modunda gizlenir", () => {
    renderLikidite();
    expect(screen.queryByRole("button", { name: "Sayı" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Aylık değişim" })).toBeNull();
  });

  it("legend formatPercent ile gösterilir (yüzde işareti içerir)", () => {
    renderLikidite();
    const legend = screen.getByRole("list", { name: /lejant/i }).textContent!;
    expect(legend).toMatch(/%/);
  });
});

describe("TurkeyMap — dönem damgası", () => {
  const kayit: Snap = {
    data: { TR100: 5000 },
    prevData: {},
    period: 202604, // devir'den farklı ay — metrik başına damga göstermeli.
  };
  const park: Snap = {
    data: { TR100: 58000 },
    prevData: {},
    period: devir.period, // devir ile aynı — likidite görünür + tek damga.
  };

  it("seçili metriğe göre formatPeriod(period) gösterir; likiditede devir.period kullanılır", () => {
    render(<TurkeyMap metrics={{ devir, kayit, park }} />);
    expect(screen.getByText("Mayıs 2026")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Kayıt" }));
    expect(screen.getByText("Nisan 2026")).toBeInTheDocument();
    expect(screen.queryByText("Mayıs 2026")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Likidite" }));
    expect(screen.getByText("Mayıs 2026")).toBeInTheDocument();
  });
});

describe("TurkeyMap — initialMetric", () => {
  const kayit: Snap = {
    data: { TR100: 5000 },
    prevData: {},
    period: devir.period,
  };

  it("respects an initialMetric of kayit when kayit is available", () => {
    render(<TurkeyMap metrics={{ devir, kayit }} initialMetric="kayit" />);
    expect(screen.getByRole("button", { name: "Kayıt" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("falls back to devir when the requested initialMetric is unavailable", () => {
    render(<TurkeyMap metrics={{ devir }} initialMetric="kayit" />);
    // Tek metrik olduğu için buton çubuğu yok; damga yine de devir dönemini gösterir.
    expect(screen.getByText("Mayıs 2026")).toBeInTheDocument();
  });
});

describe("TurkeyMap — sr-only özet metrik-farkında", () => {
  const kayit: Snap = {
    data: { TR100: 5000 },
    prevData: { TR100: 4800 },
    period: devir.period,
  };
  const park: Snap = {
    data: { TR100: 58000 },
    prevData: {},
    period: devir.period,
  };

  it("seçili metriğe göre farklı bir sr-only cümle gösterir (devir/kayıt/likidite)", () => {
    render(<TurkeyMap metrics={{ devir, kayit, park }} />);
    expect(
      screen.getByText("81 ilin son ay devir haritası; ayrıntılar aşağıdaki tabloda.")
    ).toHaveClass("sr-only");

    fireEvent.click(screen.getByRole("button", { name: "Kayıt" }));
    expect(
      screen.getByText("81 ilin son ay kayıt haritası; ayrıntılar aşağıdaki tabloda.")
    ).toHaveClass("sr-only");
    expect(
      screen.queryByText("81 ilin son ay devir haritası; ayrıntılar aşağıdaki tabloda.")
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Likidite" }));
    expect(
      screen.getByText("81 ilin son ay likidite haritası; ayrıntılar aşağıdaki tabloda.")
    ).toHaveClass("sr-only");
  });
});

describe("TurkeyMap — ikincil görünüm kalıcılığı (PERSIST kararı pinlendi)", () => {
  const kayit: Snap = {
    data: { TR100: 5000, TR310: 3000 },
    prevData: { TR100: 4800, TR310: 3100 },
    period: devir.period,
  };

  it("Aylık değişim seçiliyken metrik Devir'den Kayıt'a değişince görünüm sıfırlanmaz, seçili kalır", () => {
    const { container } = render(<TurkeyMap metrics={{ devir, kayit }} />);
    const svg = container.querySelector("svg")!;

    fireEvent.click(screen.getByRole("button", { name: "Aylık değişim" }));
    expect(svg).toHaveAttribute("data-mode", "degisim");

    fireEvent.click(screen.getByRole("button", { name: "Kayıt" }));
    // Karar: PERSIST — Kayıt'ın da prevData'sı olduğundan ikincil toggle yine
    // görünür ve önceki seçim ("Aylık değişim") korunur (mevcut davranış; bu
    // test onu bilinçli olarak belgeler/pinler).
    expect(screen.getByRole("button", { name: "Aylık değişim" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(svg).toHaveAttribute("data-mode", "degisim");
  });
});
