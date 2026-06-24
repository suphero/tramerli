const STEPS = [
  { n: 1, t: "Aracınızı seçin", d: "Marka, model ve yıl" },
  { n: 2, t: "Tramerinizi girin", d: "Hasar tarihi ve tutarı (yoksa boş bırakın)" },
  { n: 3, t: "Değerini görün", d: "Tramer etkisi düşülmüş güncel değer" },
];

export function HowItWorks() {
  return (
    <section className="border-y border-border bg-card px-4 py-10 sm:px-6">
      <p className="mb-7 text-center text-xs uppercase tracking-wide text-muted-foreground">
        3 adımda sonuç
      </p>
      <div className="mx-auto flex max-w-3xl flex-col gap-7 sm:flex-row sm:gap-5">
        {STEPS.map((s) => (
          <div key={s.n} className="flex-1 text-center">
            <div
              className={`mx-auto mb-3 flex h-9 w-9 items-center justify-center rounded-full font-bold ${
                s.n === 3
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-primary"
              }`}
            >
              {s.n}
            </div>
            <div className="text-sm font-semibold">{s.t}</div>
            <div className="mt-1 text-sm text-muted-foreground">{s.d}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
