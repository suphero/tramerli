import { describe, it, expect } from "vitest";
import { summarizeModelYearAge, summarizeAgeByVehicleType } from "@/lib/model-year-stats";
import type { ModelYearStatRow } from "@/lib/db";

// Kurgu: otomobil, dönem 2025. cohort'lar: 2025(yaş0)=200, 2024(yaş1)=300, 1983_(yaş42)=100.
// Ortalama = (0*200+1*300+42*100)/600 = 4500/600 = 7,5. Medyan: sıralı yaş [0,1,42],
// adet [200,300,100], toplam 600, yarı 300 → kümülatif 200(<300),500(>=300 → yaş1) → 1.
const rows2025: ModelYearStatRow[] = [
  { vehicleType: "otomobil", modelYear: "_T", period: 2025, value: 600 },
  { vehicleType: "otomobil", modelYear: "2025", period: 2025, value: 200 },
  { vehicleType: "otomobil", modelYear: "2024", period: 2025, value: 300 },
  { vehicleType: "otomobil", modelYear: "1983_", period: 2025, value: 100 },
];
// Önceki dönem 2024: 2024(yaş0)=250, 1983_(yaş41)=50 → ort = (0*250+41*50)/300 = 2050/300 ≈ 6,833.
const rows2024: ModelYearStatRow[] = [
  { vehicleType: "otomobil", modelYear: "_T", period: 2024, value: 300 },
  { vehicleType: "otomobil", modelYear: "2024", period: 2024, value: 250 },
  { vehicleType: "otomobil", modelYear: "1983_", period: 2024, value: 50 },
];
const all = [...rows2024, ...rows2025];

describe("summarizeModelYearAge", () => {
  it("boş → null", () => { expect(summarizeModelYearAge([], "otomobil")).toBeNull(); });

  it("araç türü hiç yoksa → null", () => { expect(summarizeModelYearAge(all, "kamyon")).toBeNull(); });

  it("ortalama ve medyan yaş, toplam park", () => {
    const s = summarizeModelYearAge(all, "otomobil")!;
    expect(s.latestPeriod).toBe(2025);
    expect(s.averageAge).toBeCloseTo(7.5, 5);
    expect(s.medianAge).toBe(1);
    expect(s.totalPark).toBe(600);
  });

  it("YoY yaş farkı (2025 ort − 2024 ort)", () => {
    const s = summarizeModelYearAge(all, "otomobil")!;
    expect(s.yoyAgeDelta).toBeCloseTo(7.5 - 2050 / 300, 5);
  });

  it("dağılım model-yılına göre sıralı; açık band '1983 ve öncesi' etiketli, yaş 1983 kabul", () => {
    const s = summarizeModelYearAge(all, "otomobil")!;
    expect(s.distribution.map((d) => d.modelYear)).toEqual([1983, 2024, 2025]);
    expect(s.distribution[0].label).toBe("1983 ve öncesi");
    expect(s.distribution[0].age).toBe(42);
    expect(s.distribution[0].value).toBe(100);
  });

  it("trend tüm dönemleri içerir", () => {
    const s = summarizeModelYearAge(all, "otomobil")!;
    expect(s.ageTrend.map((t) => t.period)).toEqual([2024, 2025]);
    expect(s.ageTrend[1].averageAge).toBeCloseTo(7.5, 5);
  });

  it("bütünlük: Σcohort (600) == _T (600) → showIntegrity true", () => {
    expect(summarizeModelYearAge(all, "otomobil")!.showIntegrity).toBe(true);
  });

  it("tek dönem varsa yoyAgeDelta null", () => {
    const s = summarizeModelYearAge(rows2025, "otomobil")!;
    expect(s.yoyAgeDelta).toBeNull();
  });
});

describe("summarizeAgeByVehicleType", () => {
  const multi: ModelYearStatRow[] = [
    ...rows2025,
    { vehicleType: "kamyonet", modelYear: "_T", period: 2025, value: 1000 },
    { vehicleType: "kamyonet", modelYear: "2020", period: 2025, value: 1000 },
    { vehicleType: "toplam", modelYear: "_T", period: 2025, value: 1600 },
    { vehicleType: "toplam", modelYear: "2025", period: 2025, value: 1600 },
  ];
  it("türleri park DESC sıralar, 'toplam' hariç, Türkçe etiketli", () => {
    const t = summarizeAgeByVehicleType(multi, 2025);
    expect(t.map((r) => r.vehicleType)).toEqual(["kamyonet", "otomobil"]); // 1000 > 600
    expect(t[0].label).toBe("Kamyonet");
    expect(t.find((r) => r.vehicleType === "kamyonet")!.averageAge).toBeCloseTo(5, 5); // 2025-2020
    expect(t.find((r) => r.vehicleType === "otomobil")!.totalPark).toBe(600);
  });
});
