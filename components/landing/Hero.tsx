import Link from "next/link";

export function Hero() {
  return (
    <section className="mx-auto max-w-2xl px-4 py-14 text-center sm:px-6 sm:py-20">
      <span className="mb-5 inline-flex flex-wrap items-center justify-center gap-2">
        <span className="rounded-full border border-[#f0e2c9] bg-accent px-3 py-1.5 text-xs uppercase tracking-wide text-accent-foreground">
          Ücretsiz Araç Değerleme
        </span>
        <span className="rounded-full border border-[#f0e2c9] bg-accent px-3 py-1.5 text-xs uppercase tracking-wide text-accent-foreground">
          Resmî TSB değerleriyle
        </span>
      </span>
      <h1 className="font-serif text-5xl font-semibold leading-tight tracking-tight text-[#152b46]">
        Aracınız bugün
        <br />
        kaç para eder?
      </h1>
      <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-muted-foreground">
        Tramer kaydı aracınızın değerini ne kadar düşürdü? Aracınızı seçin,
        hasar geçmişinizi girin; resmî TSB değerine dayalı güncel piyasa
        değerini saniyeler içinde gösterelim.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/hesapla"
          className="rounded-xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground"
        >
          Ücretsiz Hesapla →
        </Link>
        <span className="text-sm text-muted-foreground">30 saniyede · kayıt yok</span>
      </div>
    </section>
  );
}
