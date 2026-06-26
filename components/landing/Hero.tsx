import { VehicleQuickForm } from "@/components/VehicleQuickForm";
import { Card, CardContent } from "@/components/ui/card";

export function Hero() {
  return (
    <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="text-center lg:text-left">
        <span className="mb-5 inline-flex flex-wrap items-center justify-center gap-2 lg:justify-start">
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
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-muted-foreground lg:mx-0">
          Tramer kaydı aracınızın değerini ne kadar düşürdü? Aracınızı seçin,
          hasar geçmişinizi girin; resmî TSB değerine dayalı güncel piyasa
          değerini saniyeler içinde gösterelim.
        </p>
        <p className="mt-4 text-sm text-muted-foreground">30 saniyede · kayıt yok</p>
      </div>

      <Card className="mx-auto w-full max-w-md">
        <CardContent className="space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#152b46]">
            <span aria-hidden="true">🚗</span> Aracınız
          </div>
          <VehicleQuickForm />
          <p className="text-center text-xs text-muted-foreground">
            Tramer kaydınızı açılan sayfada ekleyebilirsiniz.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
