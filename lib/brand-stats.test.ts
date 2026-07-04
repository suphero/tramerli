// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { summarizeBrandStats } from "@/lib/brand-stats";
import type { BrandStatRow } from "@/lib/db";

describe("summarizeBrandStats", () => {
  // Bütünlük sapması (>%1) uyarısı GERÇEK bir prod tanı sinyali: Σ(marka)+Diğer, _T'ye
  // uymuyorsa veri pipeline'ı bozuk demektir. Buradaki bazı testler bu sapmayı BİLEREK
  // tetikliyor — console.warn'ı spy'layıp sustur (aksi halde geçen testler stderr'e
  // "[markaya-gore-kayit] bütünlük sapması" basıp CI logunu kirletiyor). Sinyalin
  // gerçekten çalıştığı aşağıdaki pinli testte warnSpy ile AYRICA doğrulanır.
  let warnSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    warnSpy.mockRestore();
  });

  it("boş snapshot → null", () => {
    expect(summarizeBrandStats([])).toBeNull();
  });

  it("markaları değere göre DESC sıralar, Toplam/Diğer tablo satırlarında yok, Diğer ayrı alanda", () => {
    const rows: BrandStatRow[] = [
      { name: "Toplam", code: "_T", period: 202605, value: 330 },
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "FORD", code: "16750", period: 202605, value: 160 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.period).toBe(202605);
    expect(s.brandRows.map((r) => r.name)).toEqual(["FORD", "BMW"]);
    expect(s.brandRows.some((r) => r.name === "Toplam" || r.name === "Diğer")).toBe(false);
    expect(s.otherRow).toEqual({ code: "_O", name: "Diğer", value: 50, mom: null });
    expect(s.leader).toEqual(s.brandRows[0]);
    expect(s.leader?.name).toBe("FORD");
  });

  describe("eksiksizlik: taban isim-anahtarlı — snapshot'ta (son İKİ dönem) görülen tüm gerçek markalar", () => {
    const rows: BrandStatRow[] = [
      { name: "Toplam", code: "_T", period: 202605, value: 330 },
      { name: "FORD", code: "16750", period: 202605, value: 160 },
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
    ];

    it("yalnız snapshot'ta görülen adlar taban — statik liste yok, satır uydurulmaz", () => {
      const s = summarizeBrandStats(rows)!;
      expect(s.brandRows).toHaveLength(2);
      expect(s.brandRows.map((r) => r.name)).toEqual(["FORD", "BMW"]);
    });

    it("0 satırlar toplamı değiştirmez — bütünlük kuralı yine DEVREDE", () => {
      const s = summarizeBrandStats(rows)!;
      expect(s.showShare).toBe(true); // 160+120+50 == 330
    });

    it("önceki dönemde değeri olup son dönemde satırı olmayan marka 0 ile tabana girer, MoM −%100 (gerçek düşüş)", () => {
      const s = summarizeBrandStats([
        ...rows,
        { name: "TOGG", code: "33430", period: 202604, value: 200 }, // önceki ay 200, bu ay satırsız
      ])!;
      const togg = s.brandRows.find((r) => r.name === "TOGG")!;
      expect(togg).toEqual({ code: "33430", name: "TOGG", value: 0, mom: -1 });
      expect(s.brandRows).toHaveLength(3);
    });

    it("hiç gerçek marka kaydı yoksa (hepsi 0) leader null — /bul kartı 0'lı lider basmaz", () => {
      const s = summarizeBrandStats([
        { name: "Toplam", code: "_T", period: 202605, value: 0 },
        { name: "Diğer", code: "_O", period: 202605, value: 0 },
      ])!;
      expect(s.brandRows).toHaveLength(0);
      expect(s.leader).toBeNull();
    });

    it("D1'den code gelmezse (null) name'e düşer — React key her zaman non-null string", () => {
      const s = summarizeBrandStats([
        { name: "Toplam", code: "_T", period: 202605, value: 330 },
        { name: "BMW", code: null, period: 202605, value: 120 },
        { name: "Diğer", code: "_O", period: 202605, value: 50 },
      ])!;
      expect(s.brandRows[0]).toEqual({ code: "BMW", name: "BMW", value: 120, mom: null });
    });
  });

  describe("v1.1 madde 2 (rev2, 2026-07-04): Diğer brandRows dışında ayrı alanda — ekran onu en sonda ayrık satır basar", () => {
    it("Diğer brandRows'a hiç girmez — otherRow'da kalır, pay paydası yine _T", () => {
      const rows: BrandStatRow[] = [
        { name: "Toplam", code: "_T", period: 202605, value: 330 },
        { name: "FORD", code: "16750", period: 202605, value: 160 },
        { name: "BMW", code: "12640", period: 202605, value: 120 },
        { name: "Diğer", code: "_O", period: 202605, value: 50 },
      ];
      const s = summarizeBrandStats(rows)!;
      expect(s.brandRows.some((r) => r.name === "Diğer")).toBe(false);
      expect(s.otherRow).toEqual({ code: "_O", name: "Diğer", value: 50, mom: null });
      // Bütünlük toplamı Diğer'i içerir (Σ+Diğer==_T).
      expect(s.showShare).toBe(true);
    });

    it("Diğer 0-kuralından MUAF: değeri 0 olsa da otherRow üretilir (toplulaştırma satırı her zaman)", () => {
      const s = summarizeBrandStats([
        { name: "Toplam", code: "_T", period: 202605, value: 280 },
        { name: "FORD", code: "16750", period: 202605, value: 160 },
        { name: "BMW", code: "12640", period: 202605, value: 120 },
        { name: "Diğer", code: "_O", period: 202605, value: 0 },
      ])!;
      expect(s.otherRow).toEqual({ code: "_O", name: "Diğer", value: 0, mom: null });
    });
  });

  describe("v1.1 madde 3: 0-satır kuralı — görünür ⇔ value>0 VEYA prev>0", () => {
    it("her iki dönemde de 0/yok olan marka tabana HİÇ girmez (TOGG gibi tek-dönemli düşüşten farklı)", () => {
      const rows: BrandStatRow[] = [
        { name: "Toplam", code: "_T", period: 202605, value: 330 },
        { name: "FORD", code: "16750", period: 202605, value: 160 },
        { name: "BMW", code: "12640", period: 202605, value: 120 },
        { name: "Diğer", code: "_O", period: 202605, value: 50 },
        // ZERO: bu dönem açıkça 0, önceki dönemde hiç satırı yok — her iki dönemde de 0/yok.
        { name: "ZERO", code: "99999", period: 202605, value: 0 },
      ];
      const s = summarizeBrandStats(rows)!;
      expect(s.brandRows.some((r) => r.name === "ZERO")).toBe(false);
      expect(s.brandRows.map((r) => r.name)).toEqual(["FORD", "BMW"]);
    });

    it("her iki dönemde de AÇIKÇA 0 olan marka (iki satır, ikisi de value=0) tabana girmez", () => {
      const rows: BrandStatRow[] = [
        { name: "Toplam", code: "_T", period: 202605, value: 330 },
        { name: "FORD", code: "16750", period: 202605, value: 160 },
        { name: "BMW", code: "12640", period: 202605, value: 120 },
        { name: "Diğer", code: "_O", period: 202605, value: 50 },
        { name: "ZERO", code: "99999", period: 202605, value: 0 },
        { name: "ZERO", code: "99999", period: 202604, value: 0 },
      ];
      const s = summarizeBrandStats(rows)!;
      expect(s.brandRows.some((r) => r.name === "ZERO")).toBe(false);
    });

    it("−%100'e düşen marka (prev>0, bu dönem 0) GÖRÜNÜR kalır — gerçek düşüş sinyali", () => {
      const rows: BrandStatRow[] = [
        { name: "Toplam", code: "_T", period: 202605, value: 330 },
        { name: "FORD", code: "16750", period: 202605, value: 160 },
        { name: "BMW", code: "12640", period: 202605, value: 120 },
        { name: "Diğer", code: "_O", period: 202605, value: 50 },
        { name: "TOGG", code: "33430", period: 202604, value: 200 },
      ];
      const s = summarizeBrandStats(rows)!;
      const togg = s.brandRows.find((r) => r.name === "TOGG")!;
      expect(togg).toEqual({ code: "33430", name: "TOGG", value: 0, mom: -1 });
    });

    it("bu dönem 0, önceki dönem de 0 (açık satırlarla) → leader hesabı etkilenmez, boş taban yine leader null üretir", () => {
      const s = summarizeBrandStats([
        { name: "Toplam", code: "_T", period: 202605, value: 0 },
        { name: "Diğer", code: "_O", period: 202605, value: 0 },
        { name: "ZERO", code: "99999", period: 202605, value: 0 },
        { name: "ZERO", code: "99999", period: 202604, value: 0 },
      ])!;
      expect(s.brandRows).toHaveLength(0);
      expect(s.leader).toBeNull();
    });
  });

  it("total + totalMom bir önceki dönemden hesaplanır (Toplam adıyla eşleştirilir)", () => {
    const rows: BrandStatRow[] = [
      { name: "Toplam", code: "_T", period: 202604, value: 300 },
      { name: "BMW", code: "12640", period: 202604, value: 100 },
      { name: "Diğer", code: "_O", period: 202604, value: 50 },
      { name: "Toplam", code: "_T", period: 202605, value: 330 },
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.total).toBe(330);
    expect(s.totalMom).toBeCloseTo(330 / 300 - 1);
    expect(s.brandRows[0].mom).toBeCloseTo(120 / 100 - 1);
  });

  it("önceki dönem yoksa mom null (\"—\")", () => {
    const rows: BrandStatRow[] = [
      { name: "Toplam", code: "_T", period: 202605, value: 330 },
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.totalMom).toBeNull();
    expect(s.brandRows[0].mom).toBeNull();
  });

  it("Toplam satırı yoksa total null, showShare false, leader yine hesaplanır", () => {
    const rows: BrandStatRow[] = [
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.total).toBeNull();
    expect(s.showShare).toBe(false);
    expect(s.leader?.name).toBe("BMW");
  });

  it("%1 bütünlük kuralı: satır toplamı+Diğer Toplam'a yakınsa (≤%1 sapma) pay kolonu gösterilir", () => {
    // 120 + 160 + 50(Diğer) = 330 == Toplam (330) — sapma 0.
    const rows: BrandStatRow[] = [
      { name: "Toplam", code: "_T", period: 202605, value: 330 },
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "FORD", code: "16750", period: 202605, value: 160 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.showShare).toBe(true);
  });

  it("%1 bütünlük kuralı: sapma >%1 ise pay kolonu gizlenir ve loglanır (pinli)", () => {
    // satır toplamı 120+160+50 = 330; Toplam = 400 -> sapma |330-400|/400 = %17,5 > %1.
    const rows: BrandStatRow[] = [
      { name: "Toplam", code: "_T", period: 202605, value: 400 },
      { name: "BMW", code: "12640", period: 202605, value: 120 },
      { name: "FORD", code: "16750", period: 202605, value: 160 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.showShare).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it("%1 sınırında (tam %1) DEVREDE kalır — eşitlik dahil", () => {
    // Toplam = 1000, satır toplamı = 990 -> sapma tam %1.
    const rows: BrandStatRow[] = [
      { name: "Toplam", code: "_T", period: 202605, value: 1000 },
      { name: "BMW", code: "12640", period: 202605, value: 940 },
      { name: "Diğer", code: "_O", period: 202605, value: 50 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.showShare).toBe(true);
  });

  it("Diğer satırı yoksa Diğer null, tablo yine render edilebilir", () => {
    const rows: BrandStatRow[] = [
      { name: "Toplam", code: "_T", period: 202605, value: 120 },
      { name: "BMW", code: "12640", period: 202605, value: 120 },
    ];
    const s = summarizeBrandStats(rows)!;
    expect(s.otherRow).toBeNull();
  });
});
