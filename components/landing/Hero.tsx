import { VehicleQuickForm } from "@/components/VehicleQuickForm";

export function Hero() {
  return (
    <section className="bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 pb-12 pt-8 sm:px-6 sm:pb-14 sm:pt-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
        <div className="text-center lg:text-left">
          <span className="mb-5 inline-flex flex-wrap items-center justify-center gap-2 lg:justify-start">
            <span className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium uppercase tracking-wide text-gold">
              Ücretsiz Araç Değerleme
            </span>
            <span className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium uppercase tracking-wide text-navy-chip-foreground">
              Resmî TSB değerleriyle
            </span>
          </span>
          <h1 className="text-4xl font-bold leading-[1.07] tracking-tight sm:text-5xl lg:text-[3.25rem]">
            Aracınız bugün
            <br />
            <span className="text-gold">kaç para eder?</span>
          </h1>
          <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-navy-body-foreground lg:mx-0">
            Tramer kaydı aracınızın değerini ne kadar düşürdü? Aracınızı seçin, resmî TSB değerine
            dayalı güncel piyasa değerini saniyeler içinde, satış baskısı olmadan görün.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm text-navy-foreground lg:justify-start">
            <span className="inline-flex items-center gap-1.5"><span className="text-gold">✓</span> Ücretsiz</span>
            <span className="inline-flex items-center gap-1.5"><span className="text-gold">✓</span> Kayıt yok</span>
            <span className="inline-flex items-center gap-1.5"><span className="text-gold">✓</span> 30 saniye</span>
          </div>
        </div>

        <div className="mx-auto w-full max-w-md rounded-2xl bg-card p-6 text-card-foreground shadow-[0_24px_60px_rgba(5,15,30,0.35)] lg:max-w-none">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
            <span aria-hidden="true">🚗</span> Aracınızı seçin
          </div>
          <VehicleQuickForm />
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Tramer kaydınızı açılan sayfada ekleyebilirsiniz.
          </p>
        </div>
      </div>
    </section>
  );
}
