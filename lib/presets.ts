export type FinderAxis = "reel" | "fiyat" | "yas";
export type FinderSort =
  | "retention_desc"
  | "retention_asc"
  | "price_desc"
  | "price_asc"
  | "age_drop_min"
  | "age_drop_max";

export type FinderPreset = {
  slug: string;
  axis: FinderAxis;
  sort: FinderSort;
  // Only meaningful on the "yas" axis — model-level rows vs. brand-level medians.
  level?: "model" | "marka";
  title: string; // <title>
  h1: string;
  description: string; // meta description
  menuTitle: string; // hub menu label
  menuDesc: string; // hub menu one-liner
  intro: string; // detail page intro paragraph
};

// Ayrım cümleleri (spec İlke #4): reel ve yaş aileleri birbirine karışmasın diye
// her ailenin intro'su karşı aileye çapraz link veren tek cümleyle biter.
const REEL_TO_YAS_NOTE =
  " Bu liste aynı aracın zaman içindeki reel değişimini ölçer; model yılı (yaş) farkı için Yaşa göre değer kaybı listelerine bakın.";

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
      "Son 12 ayda nominal fiyatı artmış olsa bile çoğu araç enflasyon karşısında alım gücü kaybeder. Aşağıdaki modeller, reel (enflasyon-düzeltmeli) değerini en iyi koruyanlar." +
      REEL_TO_YAS_NOTE,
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
      "Aşağıdaki modeller son 12 ayda reel (enflasyon-düzeltmeli) olarak en çok değer kaybedenler — nominal fiyatları artmış olsa bile alım gücü olarak gerilediler." +
      REEL_TO_YAS_NOTE,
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
  {
    slug: "yasa-gore-deger-kaybi-en-dusuk-araclar",
    axis: "yas",
    sort: "age_drop_min",
    level: "model",
    title: "Yaşa Göre Değer Kaybı En Düşük Araçlar | Tramerli",
    h1: "Yaşa göre değer kaybı en düşük araçlar",
    description:
      "Model yılı farkına göre değerini en iyi koruyan araçlar — aynı modelin güncel TSB kasko değerleri karşılaştırılır. 1-5 yıl aralığında inceleyin.",
    menuTitle: "Yaşa göre değer kaybı en düşük araçlar",
    menuDesc: "Yaş farkına göre değerini en iyi koruyan modeller.",
    intro:
      "Aynı modelin farklı model yıllarının bugünkü TSB kasko değerleri karşılaştırılır: N yıl eski modelin değeri, en yeni model yılına göre ne kadar düşük? Aşağıdaki araçlar yaş farkından en az etkilenenler. Bu liste model yılı farkını ölçer; aynı aracın son 12 aydaki enflasyon-düzeltmeli değişimi için Reel değerini koruyan araçlar listesine bakın.",
  },
  {
    slug: "yasa-gore-deger-kaybi-en-yuksek-araclar",
    axis: "yas",
    sort: "age_drop_max",
    level: "model",
    title: "Yaşa Göre Değer Kaybı En Yüksek Araçlar | Tramerli",
    h1: "Yaşa göre değer kaybı en yüksek araçlar",
    description:
      "Model yılı farkına göre en hızlı değer kaybeden araçlar — aynı modelin güncel TSB kasko değerleri karşılaştırılır. 1-5 yıl aralığında inceleyin.",
    menuTitle: "Yaşa göre değer kaybı en yüksek araçlar",
    menuDesc: "Yaş farkıyla en hızlı değer kaybeden modeller.",
    intro:
      "Aynı modelin farklı model yıllarının bugünkü TSB kasko değerleri karşılaştırılır. Aşağıdaki araçlarda yaş farkı değeri en çok eritiyor — ikinci elde pazarlık payı da genelde burada doğar. Bu liste model yılı farkını ölçer; zaman içindeki reel değişim için Reel değer kaybeden araçlar listesine bakın.",
  },
  {
    slug: "yasa-gore-deger-kaybi-en-dusuk-markalar",
    axis: "yas",
    sort: "age_drop_min",
    level: "marka",
    title: "Yaşa Göre Değer Kaybı En Düşük Markalar | Tramerli",
    h1: "Yaşa göre değer kaybı en düşük markalar",
    description:
      "Modellerinin yaş farkı değer kaybı medyanına göre değerini en iyi koruyan markalar — güncel TSB kasko değerleriyle, 1-5 yıl aralığında.",
    menuTitle: "Yaşa göre değer kaybı en düşük markalar",
    menuDesc: "Yaş farkından en az etkilenen markalar (medyan).",
    intro:
      "Her markanın modellerinde aynı modelin farklı model yıllarının bugünkü TSB değerleri karşılaştırılır; markanın sırası modellerinin medyan kaybıyla belirlenir. Aşağıdaki markaların modelleri yaş farkından en az etkilenenler. En az 3 modeli karşılaştırılabilen markalar listelenir.",
  },
  {
    slug: "yasa-gore-deger-kaybi-en-yuksek-markalar",
    axis: "yas",
    sort: "age_drop_max",
    level: "marka",
    title: "Yaşa Göre Değer Kaybı En Yüksek Markalar | Tramerli",
    h1: "Yaşa göre değer kaybı en yüksek markalar",
    description:
      "Modellerinin yaş farkı değer kaybı medyanına göre en hızlı değer kaybeden markalar — güncel TSB kasko değerleriyle, 1-5 yıl aralığında.",
    menuTitle: "Yaşa göre değer kaybı en yüksek markalar",
    menuDesc: "Yaş farkıyla en hızlı değer kaybeden markalar (medyan).",
    intro:
      "Her markanın modellerinde aynı modelin farklı model yıllarının bugünkü TSB değerleri karşılaştırılır; markanın sırası modellerinin medyan kaybıyla belirlenir. Aşağıdaki markalarda yaş farkı değeri en hızlı eritiyor. En az 3 modeli karşılaştırılabilen markalar listelenir.",
  },
];

export const PRESET_SLUGS: string[] = FINDER_PRESETS.map((p) => p.slug);

export function getPreset(slug: string): FinderPreset | undefined {
  return FINDER_PRESETS.find((p) => p.slug === slug);
}
