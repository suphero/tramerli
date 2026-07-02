export type GuideSection = { heading?: string; body: string[] };
export type GuideFaqItem = { question: string; answer: string };
export type Guide = {
  slug: string;
  title: string;
  h1: string;
  description: string;
  intro: string;
  sections: GuideSection[];
  faq: GuideFaqItem[];
  cta: { lead: string };
  related: string[];
  updated: string;
};

export const GUIDES: Guide[] = [
  {
    slug: "arac-deger-kaybi",
    title: "Araç Değer Kaybı: Tazminat mı, Piyasa Değeri mi? | Tramerli",
    h1: "Araç değer kaybı: tazminat mı, piyasa değeri mi?",
    description:
      "'Araç değer kaybı' iki farklı şeyi anlatır: kaza sonrası sigortadan istenen değer kaybı tazminatı ve aracın piyasadaki değer düşüşü. Farkı ve hangi durumda ne yapacağınızı açıklıyoruz.",
    intro:
      "'Değer kaybı' arayanların bir kısmı kaza sonrası sigortadan alınabilecek tazminatı, bir kısmı aracının piyasa değerindeki düşüşü merak eder. Bunlar farklı kavramlardır ve farklı yollara çıkar — bu rehber ikisini ayırır.",
    sections: [
      {
        heading: "İki farklı 'değer kaybı' var",
        body: [
          "Değer kaybı tazminatı: Kazadan sonra aracınız kusursuz onarılsa bile ikinci el piyasasında 'hasar kayıtlı' hâle gelir ve değeri düşer. Kusursuz ya da az kusurlu tarafsanız, bu düşüşü karşı tarafın zorunlu trafik sigortasından tazminat olarak talep edebilirsiniz. Bu hukuki bir süreçtir.",
          "Piyasa değer kaybı: Aracın yaşlanması, kilometresi ve piyasa koşulları nedeniyle zaman içinde yaşadığı doğal değer düşüşüdür. Kimseden talep edilmez; alım-satım kararlarında bilinmesi gereken bir veridir. Tramerli'nin gösterdiği budur.",
        ],
      },
      {
        heading: "Değer kaybı tazminatı nasıl işler?",
        body: [
          "Talep, kazada kusurlu tarafın zorunlu trafik sigortası şirketine yapılır. Tutar, Karayolları Motorlu Araçlar Zorunlu Mali Sorumluluk Sigortası Genel Şartları'ndaki yönteme göre ve sigorta eksperi raporuyla belirlenir; aracın piyasa değeri, hasarın niteliği ve kusur oranı hesabı etkiler.",
          "Sigorta şirketiyle anlaşamazsanız Sigorta Tahkim Komisyonu'na başvurabilirsiniz. Süreler ve şartlar mevzuat değişikliklerine tabidir (genel kural iki yıllık zamanaşımıdır); güncel durumu başvurudan önce doğrulayın.",
          "Önemli: Tam kusurlu taraf kendi aracı için değer kaybı tazminatı alamaz. Kesin tutar tespiti için eksper raporu gerekir — internetteki hiçbir hesaplayıcı (Tramerli dahil) bu raporun yerine geçmez.",
        ],
      },
      {
        heading: "Tramerli hangi tarafı gösterir?",
        body: [
          "Tramerli, tazminat hesaplamaz. Aracınızın Türkiye Sigorta Birliği (TSB) aylık kasko değer listesine dayalı güncel referans değerini, tramer kaydının bu değere etkisini ve değerin aylara göre seyrini gösterir.",
          "Piyasa tarafını iki eksende görebilirsiniz: aynı aracın zaman içindeki reel (enflasyon-düzeltmeli) değişimi ve aynı modelin farklı model yılları arasındaki yaşa göre değer farkı. Piyasa sayfasındaki listeler bu iki eksene göre en iyi/en kötü modelleri ve markaları sıralar.",
          "Tazminat sürecine girecekseniz bile aracınızın güncel piyasa değerini bilmek işinize yarar: eksper raporundaki değer tespitini anlamlandırmanın en hızlı yolu resmî referans değeri görmektir.",
        ],
      },
    ],
    cta: {
      lead:
        "Aracınızın güncel TSB referans değerini ve tramer etkisini ücretsiz görün — tazminat değil, piyasa değeri: karar vermeden önce elinizdeki gerçek rakamı bilin.",
    },
    faq: [
      {
        question: "Değer kaybı tazminatını kim talep edebilir?",
        answer:
          "Kazada kusursuz ya da az kusurlu olan taraf, karşı tarafın zorunlu trafik sigortasından talep edebilir. Tam kusurlu taraf talep edemez.",
      },
      {
        question: "Tramer kaydı ile değer kaybı tazminatı aynı şey mi?",
        answer:
          "Hayır. Tramer, hasarın sigortaya yansımış kaydıdır; tazminat ise o hasarın araçta yarattığı kalıcı değer düşüşünün hukuken karşılanmasıdır. Tramer kaydı, tazminat sürecinde delil olarak kullanılır.",
      },
      {
        question: "Tramerli değer kaybı tazminatı hesaplar mı?",
        answer:
          "Hayır. Tramerli aracın piyasa/referans değerini gösterir. Tazminat tutarı yalnızca sigorta eksperi raporuyla ve Genel Şartlar'daki yönteme göre belirlenir.",
      },
      {
        question: "Aracım kaza yapmadı ama değer kaybediyor; tazminat alabilir miyim?",
        answer:
          "Hayır. Yaşlanma ve piyasa koşullarından kaynaklanan doğal değer düşüşü tazminata konu olmaz; bu piyasa değer kaybıdır ve Tramerli'de takip edebilirsiniz.",
      },
    ],
    related: ["tramer-nedir", "tramer-deger-dusurur-mu", "kasko-deger-listesi"],
    updated: "2026-07-02",
  },
  {
    slug: "tramer-nedir",
    title: "Tramer Nedir? Tramer Kaydı Ne Demek? | Tramerli",
    h1: "Tramer nedir? Tramer kaydı ne demek?",
    description:
      "Tramer kaydı nedir, neyi gösterir, aracın değerini neden etkiler? Kısaca açıklıyoruz; aracınızın tramerli güncel değerini ücretsiz hesaplayın.",
    intro:
      "Tramer, bir aracın sigortaya yansımış hasar geçmişinin kaydıdır. Halk arasında 'tramer' denir; kayıtları bugün resmî olarak SBM (Sigorta Bilgi ve Gözetim Merkezi) tutar.",
    sections: [
      {
        heading: "Tramer ne anlama gelir?",
        body: [
          "TRAMER aslında eski 'Trafik Sigortaları Bilgi Merkezi'nin kısaltmasıydı; bu yapı SBM'ye bağlandı. Yine de günlük dilde araçların kasko/trafik sigortasından ödenmiş hasar geçmişine 'tramer kaydı' denmeye devam ediyor.",
          "Bir araçta tramer kaydı olması, o aracın geçmişte bir kaza ya da hasar yaşadığını ve sigortadan ödeme yapıldığını gösterir.",
        ],
      },
      {
        heading: "Tramer kaydı neyi gösterir, neyi göstermez?",
        body: [
          "Kayıt; hasarın tarihini, türünü ve ödenen tutarı içerir. Genel olarak yaklaşık 2003'ten bu yana yapılan kasko/trafik ödemelerini kapsar.",
          "Cam, anahtar, ses sistemi gibi bazı kalemler ile mini onarım ödemeleri kayıtların dışında kalabilir.",
        ],
      },
      {
        heading: "Tramer aracın değerini neden düşürür?",
        body: [
          "Alıcılar hasar geçmişi olan araca daha temkinli yaklaşır; bu da piyasa değerini düşürür. Düşüş; hasarın tutarına ve türüne (örneğin şasi, hava yastığı) bağlıdır — yalnızca kaç kez olduğuna değil.",
        ],
      },
    ],
    cta: {
      lead:
        "Aracınızda tramer var mı, değerini ne kadar düşürmüş? Resmî TSB değerine göre saniyeler içinde görün.",
    },
    faq: [
      {
        question: "Tramer ile hasar kaydı aynı şey mi?",
        answer:
          "Pratikte evet; ikisi de aracın sigortaya yansımış hasar geçmişini anlatır.",
      },
      {
        question: "Her tramer kaydı kötü müdür?",
        answer:
          "Hayır. Küçük tutarlı bir hasar değeri çok az düşürürken; şasi veya hava yastığı gibi ağır kayıtlar ciddi etki yapar.",
      },
    ],
    related: ["tramer-sorgulama", "tramer-deger-dusurur-mu", "tramer-kac-yil-tutulur"],
    updated: "2026-06-26",
  },
  {
    slug: "tramer-sorgulama",
    title: "Tramer Kaydı Nasıl Sorgulanır? e-Devlet, SMS ve Plaka | Tramerli",
    h1: "Tramer kaydı nasıl sorgulanır?",
    description:
      "Tramer/hasar kaydı e-Devlet, 5664 SMS ve SBM üzerinden nasıl sorgulanır? Kanalları ve ücretleri açıklıyoruz. Öğrendiğiniz oranla aracınızın değerini hesaplayın.",
    intro:
      "Tramer kaydını birkaç resmî kanaldan öğrenebilirsiniz. Tramerli bu sorgulamayı yapmaz; burada nasıl yapılacağını anlatıyoruz — öğrendiğiniz oranı sonra hesaplayıcımıza girersiniz.",
    sections: [
      {
        heading: "e-Devlet (ücretsiz, yalnız kendi aracınız)",
        body: [
          "turkiye.gov.tr üzerinde 'Trafik Poliçe ve Hasar Bilgileri Sorgulama' hizmetiyle, adınıza kayıtlı araçların hasar/poliçe geçmişini ücretsiz görürsünüz.",
          "Önemli: Kişisel veri nedeniyle yalnızca kendi aracınızı sorgulayabilirsiniz; almak istediğiniz başka bir aracı buradan göremezsiniz.",
        ],
      },
      {
        heading: "5664 SMS ve SBM web (ücretli, her araç)",
        body: [
          "Plaka veya şasi numarasıyla 5664'e SMS atarak ya da SBM'nin web sorgu servisinden ücretli sorgu yapabilirsiniz. Bu kanallar başka bir aracı da sorgulamaya izin verir.",
          "Ücretler kanala ve sorgu türüne göre değişir; güncel tutarı ilgili operatörün veya SBM'nin sayfasından teyit edin.",
        ],
      },
      {
        heading: "Öğrendikten sonra: aracın değeri",
        body: [
          "Tramer oranını veya tutarını öğrendiğinizde, bunun aracın güncel değerini ne kadar düşürdüğünü merak edersiniz. Tramerli tam burada devreye girer.",
        ],
      },
    ],
    cta: {
      lead:
        "Tramer oranını öğrendin mi? O tramerle aracın bugün kaç eder, resmî TSB değerine göre hesapla.",
    },
    faq: [
      {
        question: "Tramer sorgulama ücretsiz mi?",
        answer:
          "e-Devlet kendi aracınız için ücretsizdir. 5664 SMS ve SBM web sorguları ücretlidir; başka araçları yalnız bu ücretli kanallardan sorgulayabilirsiniz.",
      },
      {
        question: "Plaka ile başkasının aracını sorgulayabilir miyim?",
        answer:
          "e-Devlet'ten hayır (yalnız kendi aracınız). Ücretli SBM/5664 kanallarından plaka veya şasi ile sorgulanabilir.",
      },
    ],
    related: ["tramer-nedir", "tramer-deger-dusurur-mu"],
    updated: "2026-06-26",
  },
  {
    slug: "tramer-deger-dusurur-mu",
    title: "Tramer Kaydı Aracın Değerini Ne Kadar Düşürür? | Tramerli",
    h1: "Tramer kaydı aracın değerini ne kadar düşürür?",
    description:
      "Tramer kaydı aracın değerini ne kadar düşürür? Oran, hasarın türü ve tutarına göre değişir. Kendi aracınızda tramersiz vs tramerli farkı ücretsiz görün.",
    intro:
      "Kısa cevap: değişir. Düşüşü belirleyen tek şey kaç kez hasar olduğu değil; hasarın tutarı ve türüdür.",
    sections: [
      {
        heading: "Oran nasıl etki eder?",
        body: [
          "Tramerli'nin mantığı şudur: girilen tramer, oluştuğu tarihteki kasko değerine oranlanır; aynı oran bugünkü TSB kasko değerine uygulanıp düşülür. Böylece güncel değer üzerindeki somut etkiyi görürsünüz.",
        ],
      },
      {
        heading: "Türü orandan önemlidir",
        body: [
          "Aynı tutarda bile, boya veya tampon gibi kozmetik bir hasarın etkisi; şasi, direk, hava yastığı veya 'pert' kaydından çok daha azdır. Ağır kayıtlarda mutlaka ekspertiz yaptırın.",
        ],
      },
      {
        heading: "Somut rakam neden önemli?",
        body: [
          "Satıcıysanız ilan fiyatını savunmak, alıcıysanız pazarlık yapmak için elinizde resmî bir referansa dayalı net bir rakam olması işe yarar.",
        ],
      },
    ],
    cta: {
      lead:
        "Kendi aracında dene: tramersiz değer, tramer etkisi ve tramerli güncel değeri tek ekranda gör.",
    },
    faq: [
      {
        question: "%8 tramer çok mu?",
        answer:
          "Aracın yaşına, segmentine ve hasarın türüne göre değişir. Hesaplayıcıda tramersiz değerle farkı görüp kendiniz değerlendirebilirsiniz.",
      },
      {
        question: "Bu rakam kesin satış fiyatı mı?",
        answer:
          "Hayır, referans değerdir. Aracın durumu, kilometresi ve pazarlık fiyatı etkiler.",
      },
    ],
    related: ["tramerli-arac-alinir-mi", "kasko-deger-listesi"],
    updated: "2026-06-26",
  },
  {
    slug: "tramerli-arac-alinir-mi",
    title: "Tramerli (Hasar Kayıtlı) Araç Alınır mı? | Tramerli",
    h1: "Tramerli araç alınır mı?",
    description:
      "Tramer kaydı olan araç alınır mı, nelere dikkat etmeli? Hasarın türü ve tutarına bakın; aracın o tramerle ne etmesi gerektiğini ücretsiz hesaplayın.",
    intro:
      "Alınabilir — ama bilinçli. Tramer kaydı tek başına 'alma' demek değildir; önemli olan hasarın türü, tutarı ve fiyata yansımasıdır.",
    sections: [
      {
        heading: "Önce hasarın türüne bakın",
        body: [
          "Küçük, kozmetik hasarlar (boya/tampon) çoğu araçta normaldir ve değeri az düşürür. Buna karşılık şasi, direk, hava yastığı veya 'pert' kayıtları ciddi risktir — bu durumda mutlaka ekspertiz şart.",
        ],
      },
      {
        heading: "Fiyat doğru mu?",
        body: [
          "Tramerli bir araç, tramersiz emsaline göre daha ucuz olmalı. 'Ne kadar ucuz olmalı?' sorusunun cevabı, tramer oranının güncel değere etkisinde gizli.",
        ],
      },
      {
        heading: "Pazarlıkta elinizi güçlendirin",
        body: [
          "Satıcının istediği fiyatı, aracın tramerli referans değeriyle kıyaslayın; aradaki farkı pazarlık dayanağı yapın.",
        ],
      },
    ],
    cta: {
      lead:
        "Bakmaya gitmeden önce: o tramerle araç bugün ne etmeli? Resmî TSB değerine göre hesapla.",
    },
    faq: [
      {
        question: "Az tramerli araç alınır mı?",
        answer:
          "Genelde evet; düşük tutarlı, kozmetik hasarlar değeri az düşürür. Yine de kaydın türünü ekspertizle teyit edin.",
      },
      {
        question: "Ağır hasar veya pert kayıtlı araç alınır mı?",
        answer:
          "Yüksek risk. Fiyatı cazip olsa da mutlaka detaylı ekspertiz yaptırın; bizim rakamımız bir ön-referanstır.",
      },
    ],
    related: ["tramer-deger-dusurur-mu", "tramer-sorgulama", "agir-hasar-pert-nedir"],
    updated: "2026-06-26",
  },
  {
    slug: "kasko-deger-listesi",
    title: "Kasko Değer Listesi Nedir? TSB Kasko Değeri Nasıl Belirlenir? | Tramerli",
    h1: "Kasko değer listesi nedir?",
    description:
      "Kasko değer listesi nedir, TSB kasko değeri nasıl belirlenir? Sigorta primi referansı ile satış değeri farkı. Aracınızın tramerli güncel değerini ücretsiz görün.",
    intro:
      "Kasko değer listesi, Türkiye Sigorta Birliği'nin (TSB) yayımladığı ve sigortacıların referans aldığı resmî araç değer listesidir. Tramerli, hesaplamalarında bu listeyi temel alır.",
    sections: [
      {
        heading: "Listeyi kim, ne sıklıkla yayımlar?",
        body: [
          "TSB; marka, model, yıl ve motor bazında bir kasko referans değeri yayımlar. Liste düzenli olarak (aylık, zaman zaman ay içinde birden fazla) güncellenir. Bu yüzden değer 'güncel dönem'e bağlıdır.",
        ],
      },
      {
        heading: "Kasko değeri satış değeri mi?",
        body: [
          "Tam olarak değil. Kasko değeri öncelikle sigorta primi ve hasar/pert hesaplarının referansıdır. Tramerli bunu bir başlangıç noktası alır ve tramer etkisini düşerek satışta işinize yarayacak güncel bir rakama çevirir.",
        ],
      },
      {
        heading: "Neden TSB'yi temel alıyoruz?",
        body: [
          "Tahmini piyasa ortalaması yerine resmî, kurumsal bir referans kullanmak rakamı daha savunulabilir kılar — pazarlıkta dayanağınız olur.",
        ],
      },
    ],
    cta: {
      lead:
        "Aracının TSB kasko referans değerini ve tramer düşülmüş güncel halini ücretsiz gör.",
    },
    faq: [
      {
        question: "Kasko değerimi nereden öğrenirim?",
        answer:
          "Aracınızı seçtiğinizde Tramerli, TSB kasko referans değerini gösterir; tramer girerseniz tramerli halini de hesaplar.",
      },
      {
        question: "Liste neden değişiyor?",
        answer:
          "İkinci el piyasası hareketli olduğu için TSB değerleri dönemsel güncellenir; bu yüzden hep 'güncel dönem' değerini gösteririz.",
      },
    ],
    related: ["tramer-deger-dusurur-mu", "tramer-nedir"],
    updated: "2026-06-26",
  },
  {
    slug: "tramer-kac-yil-tutulur",
    title: "Tramer Kaydı Kaç Yıl Tutulur, Silinir mi? | Tramerli",
    h1: "Tramer kaydı kaç yıl tutulur, silinir mi?",
    description:
      "Tramer kaydı silinir mi, kaç yıl tutulur? Kayıtlar resmî olarak silinmez; ama güncel değere etkisi araç değer kaybettikçe azalır. Aracınızın tramerli değerini ücretsiz görün.",
    intro:
      "Kısa cevap: tramer kaydı resmî olarak silinmez; geçmiş hasar ödemeleri sistemde kalır. Asıl merak edilen 'kayıt kalıyorsa değer hep mi düşük kalır?' sorusunun cevabı ise hayır — etki zamanla değişir.",
    sections: [
      {
        heading: "Tramer kaydı silinir mi, zaman aşımı var mı?",
        body: [
          "Hayır. Kasko/trafik sigortasından ödenen hasarlar kayıt altına alınır ve resmî olarak silinmez; yaklaşık 2003'ten bu yanaki ödemeler sorgulanabilir. 'Birkaç yıl sonra düşer' yaygın bir inanıştır ama kaydın kendisi için bir zaman aşımı yoktur.",
          "Bir aracı alırken 'tramer eskidi, artık görünmez' beklentisine güvenmeyin; kayıt sorgulandığında geçmiş hasar görünmeye devam eder.",
        ],
      },
      {
        heading: "Kayıt kalıcıysa değer hep mi düşük kalır?",
        body: [
          "Önemli ayrım şu: kaydın varlığı kalıcıdır, ama güncel değer üzerindeki etkisi sabit değildir. Tramerli'nin mantığında tramer, oluştuğu tarihteki kasko değerine oranlanır; aynı oran bugünkü TSB değerine uygulanır.",
          "Araç yıllar içinde amortismana uğrayıp değer kaybettikçe, aynı oranın TL karşılığı da küçülür. Bu yüzden 5 yıl önceki bir hasarın bugünkü değer üzerindeki TL etkisi, oluştuğu günküne göre daha düşüktür.",
        ],
      },
      {
        heading: "Eski bir tramerin bugünkü etkisini görmek",
        body: [
          "Tahmin yürütmek yerine somut rakama bakın: aracınızın markası, modeli ve yılını seçip tramer tutarını girin; Tramerli, kaydın bugünkü güncel değer üzerindeki net etkisini gösterir.",
        ],
      },
    ],
    cta: {
      lead:
        "Eski bir tramer kaydı aracının bugünkü değerini ne kadar düşürüyor? Resmî TSB değerine göre saniyeler içinde gör.",
    },
    faq: [
      {
        question: "Tramer kaydı zaman aşımına uğrar mı?",
        answer:
          "Hayır, kaydın kendisi için zaman aşımı yoktur; geçmiş hasar ödemeleri sorgulandığında görünmeye devam eder. Değişen şey, kaydın güncel değer üzerindeki oransal etkisidir.",
      },
      {
        question: "10 yıl önceki tramer hâlâ değeri düşürür mü?",
        answer:
          "Etkisi azalmış olsa da dikkate alınır. Araç değer kaybettikçe aynı oranın TL karşılığı küçülür; ayrıca alıcı için belirleyici olan hasarın türüdür (kozmetik mi, şasi/hava yastığı mı).",
      },
    ],
    related: ["tramer-nedir", "tramer-deger-dusurur-mu"],
    updated: "2026-06-27",
  },
  {
    slug: "agir-hasar-pert-nedir",
    title: "Ağır Hasar ve Pert Kaydı Nedir? Pert Araç Alınır mı? | Tramerli",
    h1: "Ağır hasar ve pert kaydı nedir?",
    description:
      "Pert ve ağır hasar kaydı ne demek, aracın değerini ne kadar düşürür, pert araç alınır mı? Hasarın türünü tanıyın; aracın tramerli güncel değerini ücretsiz görün.",
    intro:
      "Her tramer kaydı aynı değildir. Küçük bir tampon ödemesiyle 'pert' kaydı arasında dağlar kadar fark vardır. Ağır hasar ve pert, aracın hem değerini hem güvenliğini ciddi etkileyen kayıtlardır — bu yüzden ayrı ele alınmayı hak eder.",
    sections: [
      {
        heading: "Pert ne demek? (ekonomik pert / total)",
        body: [
          "Pert, sigortacının aracı onarmanın ekonomik olmadığına karar verdiği durumdur. Onarım masrafı aracın değerine yaklaşır ya da aşarsa araç 'ekonomik pert' (pert-total) sayılır; ağır durumlarda araç hurdaya ayrılabilir.",
          "Pert kaydı aracın tescil/ruhsat geçmişine işlenir ve kalıcıdır. 'Pert' ile sıradan bir tramer kaydını karıştırmayın; pert çok daha ağır bir kategoridir.",
        ],
      },
      {
        heading: "Ağır hasar değeri ne kadar düşürür?",
        body: [
          "Belirleyici olan oran değil, hasarın türüdür. Boya/tampon gibi kozmetik kayıtlar değeri az düşürürken; şasi, direk, hava yastığı açması veya pert kaydı değeri çok daha sert düşürür ve alıcıyı caydırır.",
          "Aynı TL tutarındaki iki hasardan biri kozmetik biri yapısalsa, piyasadaki etkileri çok farklı olur. Bu yüzden tek bir 'yüzde kaç düşer' cevabı yoktur.",
        ],
      },
      {
        heading: "Pert veya ağır hasarlı araç alınır mı?",
        body: [
          "Alınabilir ama yüksek risklidir ve mutlaka detaylı ekspertiz ister. Fiyatın cazip görünmesi tek başına yeterli değil; yapısal onarımın kalitesi ve güvenlik (özellikle hava yastığı, şasi) bağımsız bir uzmanca teyit edilmeli.",
          "Tramerli size bir ön-referans değer verir; ağır kayıtlarda bu rakam eksper tespitinin yerini tutmaz, yalnızca pazarlık için bir başlangıç noktasıdır.",
        ],
      },
    ],
    cta: {
      lead:
        "Ağır hasar veya pert kaydı aracın referans değerini nereye çeker? Resmî TSB değerine göre hesapla — sonra ekspertizle teyit et.",
    },
    faq: [
      {
        question: "Pert kaydı silinir mi?",
        answer:
          "Hayır. Pert kaydı aracın tescil geçmişine işlenir ve kalıcıdır; sonraki sahipler de bu kaydı görebilir.",
      },
      {
        question: "Pert araca kasko veya sigorta yapılır mı?",
        answer:
          "Zorunlu trafik sigortası genelde yapılabilir; ancak kasko, pert geçmişi olan araçlarda sınırlı, şartlı ya da daha pahalı olabilir. Şirketten şirkete değişir — teklif alırken pert kaydını belirtin.",
      },
    ],
    related: ["tramerli-arac-alinir-mi", "tramer-deger-dusurur-mu"],
    updated: "2026-06-27",
  },
];

export const GUIDE_SLUGS: string[] = GUIDES.map((g) => g.slug);

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
