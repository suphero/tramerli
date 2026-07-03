// /istatistikler sayfa konfigürasyonu. Guardrail: bilgi/istatistik konumu;
// değerleme aracına yalnız cevap-sonrası çapraz link (sayfa şablonunda).
export type StatPage = {
  slug: string;
  metric: string;
  title: string;
  h1: string;
  description: string;
  intro: string;
  shortLabel: string;
};

export const STAT_PAGES: StatPage[] = [
  {
    slug: "yeni-kayit",
    metric: "yeni_kayit",
    title: "Aylık Trafiğe Yeni Kayıt İstatistikleri (TÜİK) | Tramerli",
    h1: "Türkiye'de aylık trafiğe yeni kayıt istatistikleri",
    description:
      "Türkiye'de her ay trafiğe ilk kez kaydolan araç sayıları — TÜİK Motorlu Kara Taşıtları verisiyle, taşıt türü kırılımıyla. Otomobil, motosiklet ve toplam yeni kayıt trendi.",
    intro:
      "Yeni kayıt, o ay trafiğe ilk kez çıkan taşıt sayısıdır. Rakamlar TÜİK'in Motorlu Kara Taşıtları bülteninden gelir; her ayın verisi bir sonraki ayın ortasında yayımlanır ve burada otomatik güncellenir.",
    shortLabel: "Yeni kayıt",
  },
  {
    slug: "ikinci-el-devir",
    metric: "devir",
    title: "Aylık İkinci El Araç Devir İstatistikleri (TÜİK) | Tramerli",
    h1: "Türkiye'de aylık ikinci el araç devir istatistikleri",
    description:
      "Türkiye'de her ay el değiştiren (devri yapılan) araç sayıları — TÜİK Motorlu Kara Taşıtları verisiyle, taşıt türü kırılımıyla. İkinci el araç pazarının aylık nabzı.",
    intro:
      "Devir, o ay noter üzerinden el değiştiren (devri yapılan) taşıt sayısıdır — ikinci el pazarının en doğrudan hacim göstergesi. Rakamlar TÜİK'in Motorlu Kara Taşıtları bülteninden gelir ve aylık güncellenir.",
    // LOWERCASE i intentionally — CSS uppercase + lang=tr renders İ correctly; do NOT change to İ.
    shortLabel: "ikinci el devir",
  },
  {
    slug: "kaydi-silinen",
    metric: "kayit_silinen",
    title: "Aylık Trafikten Kaydı Silinen Araç İstatistikleri (TÜİK) | Tramerli",
    h1: "Türkiye'de aylık kaydı silinen araç istatistikleri",
    description:
      "Türkiye'de her ay trafikten kaydı silinen araç sayıları — hurdaya ayrılan, ihraç edilen ve trafikten çekilen taşıtlar. TÜİK Motorlu Kara Taşıtları verisiyle, taşıt türü kırılımıyla.",
    intro:
      "Kaydı silinen, o ay trafik kaydı kapatılan taşıt sayısıdır — hurdaya ayırma, ihraç ve trafikten çekme işlemlerinin toplamı. Parktan çıkışın aylık nabzı: yeni kayıtla birlikte okunduğunda park büyümesini gösterir. Rakamlar TÜİK'in Motorlu Kara Taşıtları bülteninden gelir ve aylık güncellenir.",
    shortLabel: "Kaydı silinen",
  },
];

export const STAT_SLUGS: string[] = STAT_PAGES.map((p) => p.slug);

export function getStatPage(slug: string): StatPage | undefined {
  return STAT_PAGES.find((p) => p.slug === slug);
}
