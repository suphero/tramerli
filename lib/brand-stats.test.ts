import { describe, it, expect, vi } from "vitest";
import { summarizeBrandStats } from "@/lib/brand-stats";
import type { BrandStatRow } from "@/lib/db";

describe("summarizeBrandStats", () => {
  it("boş snapshot → null", () => {
    expect(summarizeBrandStats([])).toBeNull();
  });

  it("markaları değere göre DESC sıralar, _T/_O tablo satırlarında yok, Diğer ayrı alanda", () => {
    const rows: BrandStatRow[] = [
      { code: "_T", period: 202605, value: 330 },
      { code: "12640", period: 202605, value: 120 }, // BMW
      { code: "16750", period: 202605, value: 160 }, // FORD
      { code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.period).toBe(202605);
    expect(s.brandRows.slice(0, 2).map((r) => r.code)).toEqual(["16750", "12640"]);
    expect(s.brandRows.slice(0, 2).map((r) => r.name)).toEqual(["FORD", "BMW"]);
    expect(s.brandRows.some((r) => r.code === "_T" || r.code === "_O")).toBe(false);
    expect(s.otherRow).toEqual({ code: "_O", name: "Diğer", value: 50, mom: null });
    expect(s.leader).toEqual(s.brandRows[0]);
    expect(s.leader?.code).toBe("16750");
  });

  describe("eksiksizlik: tablo tabanı her zaman 56 gerçek marka", () => {
    const rows: BrandStatRow[] = [
      { code: "_T", period: 202605, value: 330 },
      { code: "16750", period: 202605, value: 160 }, // FORD
      { code: "12640", period: 202605, value: 120 }, // BMW
      { code: "_O", period: 202605, value: 50 },
    ];

    it("snapshot'ta satırı olmayan markalar value=0 ile eklenir; toplam 56 satır (pinli)", () => {
      const s = summarizeBrandStats(rows)!;
      expect(s.brandRows).toHaveLength(56);
      // Snapshot'ta olmayan bir marka (TOGG) 0 ile listede.
      const togg = s.brandRows.find((r) => r.code === "33430")!;
      expect(togg).toEqual({ code: "33430", name: "TOGG", value: 0, mom: null });
      // 0'lılar değer DESC sıralamada doğal dibe iner.
      expect(s.brandRows.slice(2).every((r) => r.value === 0)).toBe(true);
    });

    it("0 satırlar toplamı değiştirmez — bütünlük kuralı yine DEVREDE", () => {
      const s = summarizeBrandStats(rows)!;
      expect(s.showShare).toBe(true); // 160+120+0×54+50 == 330
    });

    it("önceki dönemde değeri olup son dönemde satırı olmayan marka MoM −%100 (gerçek düşüş)", () => {
      const s = summarizeBrandStats([
        ...rows,
        { code: "33430", period: 202604, value: 200 }, // TOGG önceki ay 200, bu ay satırsız
      ])!;
      const togg = s.brandRows.find((r) => r.code === "33430")!;
      expect(togg.value).toBe(0);
      expect(togg.mom).toBe(-1);
    });

    it('her iki dönemde de satırı olmayan marka MoM null ("—")', () => {
      const s = summarizeBrandStats([
        ...rows,
        { code: "_T", period: 202604, value: 300 }, // önceki dönem var ama TOGG'suz
      ])!;
      const togg = s.brandRows.find((r) => r.code === "33430")!;
      expect(togg.mom).toBeNull();
    });

    it("statik listede olmayan kod snapshot'tan yine listelenir (satır elenmez — 57 satır)", () => {
      const s = summarizeBrandStats([
        ...rows.map((r) => (r.code === "_T" ? { ...r, value: 340 } : r)),
        { code: "99999", period: 202605, value: 10 },
      ])!;
      expect(s.brandRows).toHaveLength(57);
      expect(s.brandRows.find((r) => r.code === "99999")).toEqual({
        code: "99999", name: "99999", value: 10, mom: null,
      });
    });

    it("hiç gerçek marka kaydı yoksa (hepsi 0) leader null — /bul kartı 0'lı lider basmaz", () => {
      const s = summarizeBrandStats([
        { code: "_T", period: 202605, value: 0 },
        { code: "_O", period: 202605, value: 0 },
      ])!;
      expect(s.brandRows).toHaveLength(56);
      expect(s.leader).toBeNull();
    });
  });

  it("total + totalMom bir önceki dönemden hesaplanır", () => {
    const rows: BrandStatRow[] = [
      { code: "_T", period: 202604, value: 300 },
      { code: "12640", period: 202604, value: 100 },
      { code: "_O", period: 202604, value: 50 },
      { code: "_T", period: 202605, value: 330 },
      { code: "12640", period: 202605, value: 120 },
      { code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.total).toBe(330);
    expect(s.totalMom).toBeCloseTo(330 / 300 - 1);
    expect(s.brandRows[0].mom).toBeCloseTo(120 / 100 - 1);
  });

  it("önceki dönem yoksa mom null (\"—\")", () => {
    const rows: BrandStatRow[] = [
      { code: "_T", period: 202605, value: 330 },
      { code: "12640", period: 202605, value: 120 },
      { code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.totalMom).toBeNull();
    expect(s.brandRows[0].mom).toBeNull();
  });

  it("_T satırı yoksa total null, showShare false, leader yine hesaplanır", () => {
    const rows: BrandStatRow[] = [
      { code: "12640", period: 202605, value: 120 },
      { code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.total).toBeNull();
    expect(s.showShare).toBe(false);
    expect(s.leader?.code).toBe("12640");
  });

  it("%1 bütünlük kuralı: satır toplamı+Diğer _T'ye yakınsa (≤%1 sapma) pay kolonu gösterilir", () => {
    // 120 + 160 + 50(Diğer) = 330 == _T (330) — sapma 0.
    const rows: BrandStatRow[] = [
      { code: "_T", period: 202605, value: 330 },
      { code: "12640", period: 202605, value: 120 },
      { code: "16750", period: 202605, value: 160 },
      { code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.showShare).toBe(true);
  });

  it("%1 bütünlük kuralı: sapma >%1 ise pay kolonu gizlenir ve loglanır (pinli)", () => {
    // satır toplamı 120+160+50 = 330; _T = 400 -> sapma |330-400|/400 = %17,5 > %1.
    const rows: BrandStatRow[] = [
      { code: "_T", period: 202605, value: 400 },
      { code: "12640", period: 202605, value: 120 },
      { code: "16750", period: 202605, value: 160 },
      { code: "_O", period: 202605, value: 50 },
    ];
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = summarizeBrandStats(rows)!;
    expect(s.showShare).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });

  it("%1 sınırında (tam %1) DEVREDE kalır — eşitlik dahil", () => {
    // _T = 1000, satır toplamı = 990 -> sapma tam %1.
    const rows: BrandStatRow[] = [
      { code: "_T", period: 202605, value: 1000 },
      { code: "12640", period: 202605, value: 940 },
      { code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.showShare).toBe(true);
  });

  it("_O satırı yoksa Diğer null, tablo yine render edilebilir", () => {
    const rows: BrandStatRow[] = [
      { code: "_T", period: 202605, value: 120 },
      { code: "12640", period: 202605, value: 120 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.otherRow).toBeNull();
  });
});
