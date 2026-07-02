const ITEMS = [
  { ic: "⛨", t: "Resmî kaynak", d: "TSB kasko değer listesi · TÜİK verisi" },
  { ic: "↻", t: "Güncel", d: "TSB dönemine göre" },
  { ic: "○", t: "Üyelik yok", d: "Kayıt ve veri istemez" },
  { ic: "✕", t: "Satış baskısı yok", d: "Sadece rakam, reklam değil" },
];

export function TrustBand() {
  return (
    <section aria-label="Neden güvenilir" className="border-b border-border bg-card">
      <div className="mx-auto grid max-w-6xl grid-cols-2 sm:grid-cols-4">
        {ITEMS.map((it, i) => (
          <div
            key={it.t}
            className={`px-4 py-5 text-center ${i > 0 ? "sm:border-l sm:border-border" : ""}`}
          >
            <div className="mb-1.5 text-lg text-gold" aria-hidden="true">{it.ic}</div>
            <h3 className="text-sm font-semibold text-foreground">{it.t}</h3>
            <p className="text-xs text-muted-foreground">{it.d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
