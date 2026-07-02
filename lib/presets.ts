export type FinderAxis = "reel" | "fiyat";
export type FinderSort = "retention_desc" | "retention_asc" | "price_desc" | "price_asc";

export type FinderPreset = {
  slug: string;
  axis: FinderAxis;
  sort: FinderSort;
  title: string; // <title>
  h1: string;
  description: string; // meta description
  menuTitle: string; // hub menu label
  menuDesc: string; // hub menu one-liner
  intro: string; // detail page intro paragraph
};

export const FINDER_PRESETS: FinderPreset[] = [
  {
    slug: "reel-degerini-koruyan-araclar",
    axis: "reel",
    sort: "retention_desc",
    title: "Reel Değerini En İyi Koruyan Araçlar | Tramerli",
    h1: "Reel değerini en iyi koruyan araçlar",
    description:
      "Enflasyona (TÜİK genel TÜFE) göre düzeltilmiş TSB kasko değerine göre son 12 ayda en az değer kaybeden araçlar. Ücretsiz, resmî veriyle.",
    menuTitle: "Reel değerini koruyan araçlar",
    menuDesc: "Enflasyona (TÜFE) göre en az değer kaybeden modeller.",
    intro:
      "Son 12 ayda nominal fiyatı artmış olsa bile çoğu araç enflasyon karşısında alım gücü kaybeder. Aşağıdaki modeller, reel (enflasyon-düzeltmeli) değerini en iyi koruyanlar.",
  },
  {
    slug: "reel-deger-kaybeden-araclar",
    axis: "reel",
    sort: "retention_asc",
    title: "Reel Değer Kaybeden Araçlar | Tramerli",
    h1: "Reel değer kaybeden araçlar",
    description:
      "Enflasyona göre alım gücü olarak en çok gerileyen araçlar; TSB kasko değeri + TÜİK genel TÜFE ile hesaplanır.",
    menuTitle: "Reel değer kaybeden araçlar",
    menuDesc: "Alım gücü olarak en çok gerileyen modeller.",
    intro:
      "Aşağıdaki modeller son 12 ayda reel (enflasyon-düzeltmeli) olarak en çok değer kaybedenler — nominal fiyatları artmış olsa bile alım gücü olarak gerilediler.",
  },
  {
    slug: "en-yuksek-degerli-araclar",
    axis: "fiyat",
    sort: "price_desc",
    title: "En Yüksek Değerli Araçlar (Güncel TSB Kasko Değeri) | Tramerli",
    h1: "En yüksek değerli araçlar",
    description:
      "Güncel TSB kasko referans değeri en yüksek araçlar. Ücretsiz, resmî veriyle güncel liste.",
    menuTitle: "En yüksek değerli araçlar",
    menuDesc: "Güncel TSB kasko değeri en yüksek modeller.",
    intro:
      "Güncel TSB kasko referans değeri en yüksek araçlar. Değerler kasko referansıdır; piyasa satış fiyatı farklı olabilir.",
  },
  {
    slug: "en-dusuk-degerli-araclar",
    axis: "fiyat",
    sort: "price_asc",
    title: "En Düşük Değerli Araçlar (Güncel TSB Kasko Değeri) | Tramerli",
    h1: "En düşük değerli araçlar",
    description:
      "Güncel TSB kasko referans değeri en düşük araçlar. Ücretsiz, resmî veriyle güncel liste.",
    menuTitle: "En düşük değerli araçlar",
    menuDesc: "Güncel TSB kasko değeri en düşük modeller.",
    intro:
      "Güncel TSB kasko referans değeri en düşük araçlar. Değerler kasko referansıdır; piyasa satış fiyatı farklı olabilir.",
  },
];

export const PRESET_SLUGS: string[] = FINDER_PRESETS.map((p) => p.slug);

export function getPreset(slug: string): FinderPreset | undefined {
  return FINDER_PRESETS.find((p) => p.slug === slug);
}
