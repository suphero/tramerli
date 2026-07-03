import { render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/catalog", () => ({
  getProvinceSnapshot: vi.fn(),
}));

import { ProvinceSection } from "@/components/ProvinceSection";
import { getProvinceSnapshot } from "@/lib/catalog";
import { PROVINCES } from "@/lib/provinces";

type Row = { code: string; period: number; value: number };

const DEVIR: Row[] = [
  { code: "TR100", period: 202605, value: 15000 },
  { code: "TR100", period: 202604, value: 14000 },
  { code: "TR310", period: 202605, value: 8000 },
  // TR310 has no previous-period row → change is "—"; TR212 (Edirne) has no
  // row at all in either period → value/change are "—".
];
const KAYIT: Row[] = [
  { code: "TR100", period: 202605, value: 5000 },
  { code: "TR100", period: 202604, value: 4800 },
  // TR310 missing → its kayit cell is "—".
];
const PARK_SAME_PERIOD: Row[] = [{ code: "TR100", period: 202605, value: 58000 }];
const PARK_OTHER_PERIOD: Row[] = [{ code: "TR100", period: 202604, value: 58000 }];

function mockSnapshots(byMetric: Record<string, Row[]>) {
  vi.mocked(getProvinceSnapshot).mockImplementation(async (metric: string = "devir") =>
    byMetric[metric] ?? []
  );
}

describe("ProvinceSection", () => {
  it("tam veri: devir + kayit + park (aynı dönem) — rows'da value/mom/kayit/likidite dolu, eksik iller '—'", async () => {
    mockSnapshots({ devir: DEVIR, kayit: KAYIT, park: PARK_SAME_PERIOD });

    const ui = await ProvinceSection();
    render(ui!);

    expect(screen.getByRole("heading", { level: 2, name: "İllere göre devir" })).toBeInTheDocument();

    const rows = screen.getAllByRole("row");
    expect(rows.length).toBe(PROVINCES.length + 1); // + header row

    const istanbulLink = screen.getByRole("link", { name: "İstanbul" });
    expect(istanbulLink).toHaveAttribute("href", "/istatistikler/ikinci-el-devir/istanbul");
    const istanbulRow = istanbulLink.closest("tr")!;
    expect(within(istanbulRow).getByText("15.000")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("+%7,14")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("5.000")).toBeInTheDocument();
    // 15000 / 58000 = %25,9 (formatPercent, 1 decimal — likidite AYNI dönem olduğundan hesaplanır).
    expect(within(istanbulRow).getByText("%25,9")).toBeInTheDocument();

    const izmirRow = screen.getByRole("link", { name: "İzmir" }).closest("tr")!;
    // Değişim "—" (önceki dönem yok); Kayıt "—" (TR310 kayit'te hiç yok); Likidite "—" (park'ta TR310 yok).
    expect(within(izmirRow).getByText("8.000")).toBeInTheDocument();
    expect(within(izmirRow).getAllByText("—")).toHaveLength(3);

    const edirneRow = screen.getByRole("link", { name: "Edirne" }).closest("tr")!;
    expect(within(edirneRow).getAllByText("—")).toHaveLength(4);

    // Confirms the map wired through successfully (end-to-end sanity, not just the table).
    await screen.findByText(/81 ilin son ay devir haritası/);
  });

  it("kayıt'sız: kayit snapshot boş — rows'ta kayit hepsi null, likidite (park aynı dönemse) yine hesaplanır", async () => {
    mockSnapshots({ devir: DEVIR, kayit: [], park: PARK_SAME_PERIOD });

    const ui = await ProvinceSection();
    render(ui!);

    const istanbulRow = screen.getByRole("link", { name: "İstanbul" }).closest("tr")!;
    expect(within(istanbulRow).getByText("15.000")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("%25,9")).toBeInTheDocument(); // likidite hâlâ dolu
    // Kayıt hücresi "—" olmalı (Değişim +%7,14 doldurduğundan tek "—" kalır).
    expect(within(istanbulRow).getAllByText("—")).toHaveLength(1);

    // Kayıt verisi hiç gelmediğinden haritanın metrik seçicisinde Kayıt butonu
    // yok (TurkeyMap kuralı); tablo başlığı artık ayrı aria-label taşır.
    expect(screen.queryByRole("button", { name: "Kayıt" })).toBeNull();
    expect(screen.getByRole("button", { name: "Kayıt kolonuna göre sırala" })).toBeInTheDocument();
  });

  it("park farklı dönemde: likidite tüm satırlarda null, devir/kayit yine dolu", async () => {
    mockSnapshots({ devir: DEVIR, kayit: KAYIT, park: PARK_OTHER_PERIOD });

    const ui = await ProvinceSection();
    render(ui!);

    const istanbulRow = screen.getByRole("link", { name: "İstanbul" }).closest("tr")!;
    expect(within(istanbulRow).getByText("15.000")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("+%7,14")).toBeInTheDocument();
    expect(within(istanbulRow).getByText("5.000")).toBeInTheDocument();
    // Likidite dönemler eşleşmediği için "—" (park verisi var ama farklı dönemden).
    expect(within(istanbulRow).getAllByText("—")).toHaveLength(1);

    // Haritanın metrik seçicisinde Likidite butonu yok (TurkeyMap kuralı — B2
    // regresyon kontrolü); tablo başlığı ayrı aria-label taşır.
    expect(screen.queryByRole("button", { name: "Likidite" })).toBeNull();
    expect(screen.getByRole("button", { name: "Likiditeye göre sırala" })).toBeInTheDocument();
  });

  it("returns null (no section) when the devir snapshot is empty", async () => {
    mockSnapshots({ devir: [], kayit: KAYIT, park: PARK_SAME_PERIOD });
    const ui = await ProvinceSection();
    expect(ui).toBeNull();
  });
});
