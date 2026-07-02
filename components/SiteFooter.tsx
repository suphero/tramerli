export function SiteFooter() {
  return (
    <footer className="mt-auto bg-navy-2 text-navy-foreground">
      <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
        <div className="flex items-center justify-between text-xs">
          <span>© 2026 Tramerli</span>
          <span>tramerli.com</span>
        </div>
        <p className="mt-4 max-w-3xl text-[11.5px] leading-relaxed text-navy-muted-foreground">
          Tramerli ücretsiz bir araç değerleme aracıdır; kişisel veri toplamaz. Değerler Türkiye
          Sigorta Birliği (TSB) aylık kasko değer listesine dayalı referans değerlerdir; aracın
          durumu, kilometresi ve pazarlığa göre değişebilir. Reel değer ve piyasa istatistiklerinde
          TÜİK verileri kullanılır. Hukuki değer kaybı tazminatı için eksper tespiti gereklidir.
        </p>
      </div>
    </footer>
  );
}
