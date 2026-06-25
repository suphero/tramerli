// Landing'in FAQPage yapısal verisini besleyen kaynak.
//
// NEDEN ÖNEMLİ: Her soru, Google'da o ifadeyle arama yapan kişiyi yakalama
// şansıdır (FAQ rich result + uzun-kuyruk eşleşmesi). Kafa kelimelerde
// ("tramer sorgulama") yarışmak yerine, kullanıcıların gerçekten yazdığı
// uzun soruları hedeflemek yeni domain için en gerçekçi yol.
//
// KURAL (Google): Buradaki soru-cevaplar sayfada GÖRÜNEN içerikle eşleşmeli.
// Görünmez FAQ markup'ı ihlal sayılır — bu yüzden bunları bir görünür FAQ
// bölümünde de render etmeyi planla.
export type FaqItem = { question: string; answer: string };

export const FAQ: FaqItem[] = [
  {
    question: "Tramer kaydı aracın değerini düşürür mü?",
    answer:
      "Evet. Girdiğiniz tramer, oluştuğu tarihteki kasko değerine oranlanır; " +
      "aynı oran bugünkü kasko değerine uygulanıp düşülür. Böylece güncel " +
      "değer üzerindeki somut etkiyi görürsünüz.",
  },
  {
    question: "Tramerli'deki kasko değeri nereden geliyor?",
    answer:
      "Türkiye Sigorta Birliği'nin (TSB) her ay yayımladığı resmî kasko değer " +
      "listesinden gelir. Tahmini değil, yayımlanan resmî rakamdır.",
  },
  {
    question: "Hesaplama ücretli mi, kayıt gerekiyor mu?",
    answer:
      "Hayır. Hesaplama tamamen ücretsizdir, üyelik ya da kayıt gerekmez; " +
      "sonucu yaklaşık 30 saniyede görürsünüz.",
  },
  {
    question: "Küçük bir cam ya da tampon hasarı da değeri düşürür mü?",
    answer:
      "Etki, hasarın o tarihteki kasko değerine oranıyla belirlenir. Küçük " +
      "tutarlı bir cam veya tampon hasarının güncel değer üzerindeki etkisi de " +
      "küçük olur; tutarı girince net rakamı görürsünüz.",
  },
  {
    question: "Tramer kaydı zamanla silinir mi?",
    answer:
      "Geçmiş hasar kayıtları resmî olarak silinmez. Ancak kaydın güncel değer " +
      "üzerindeki etkisi, aracın yıllar içinde düşen kasko değerine göre oransal " +
      "olarak değişir.",
  },
  {
    question: "Çıkan rakam kesin satış fiyatı mı?",
    answer:
      "Hayır, bir referans değerdir. Aracın bakımı, kilometresi ve pazarlık " +
      "koşulları piyasa fiyatını değiştirebilir; Tramerli size müzakerede dayanak " +
      "olacak somut bir başlangıç rakamı verir.",
  },
  {
    question: "Araç değerleme nasıl yapılır?",
    answer:
      "Aracınızın marka, model ve yılını seçip varsa tramer kaydınızı " +
      "girersiniz. Tramerli, Türkiye Sigorta Birliği'nin (TSB) resmî kasko " +
      "listesindeki güncel değeri temel alır; tramer etkisini oranlayıp düşer " +
      "ve aracınızın güncel piyasa değerini gösterir.",
  },
  {
    question: "Arabamın güncel piyasa değerini nasıl öğrenirim?",
    answer:
      "Aracınızı seçin, tramer geçmişinizi ekleyin; saniyeler içinde resmî " +
      "referans değere dayalı güncel rakamı ücretsiz görün. Sonuç bir referans " +
      "değerdir; kilometre, aracın durumu ve pazarlık fiyatı etkiler.",
  },
];
