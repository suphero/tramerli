import Link from "next/link";

export function ClosingCTA() {
  return (
    <section className="bg-primary px-4 py-12 text-center text-primary-foreground sm:px-6">
      <p className="text-2xl font-bold tracking-tight">Merak etmeyin, ücretsiz.</p>
      <p className="mt-2 text-sm text-navy-body-foreground">Kayıt yok, 30 saniyede sonuç.</p>
      <Link
        href="/hesapla"
        prefetch={false}
        className="mt-6 inline-block rounded-xl bg-gold px-7 py-3 text-base font-bold text-gold-foreground transition-colors hover:bg-gold-deep hover:text-white"
      >
        Aracımı Hesapla →
      </Link>
    </section>
  );
}
