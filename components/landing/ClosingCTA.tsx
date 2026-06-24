import Link from "next/link";

export function ClosingCTA() {
  return (
    <section className="bg-[#152b46] px-4 py-11 text-center text-white sm:px-6">
      <p className="font-serif text-2xl font-semibold tracking-tight">
        Merak etmeyin, ücretsiz.
      </p>
      <p className="mt-2 text-sm text-[#aab6c6]">Kayıt yok, 30 saniyede sonuç.</p>
      <Link
        href="/hesapla"
        className="mt-5 inline-block rounded-xl bg-[#d8a24a] px-7 py-3 text-base font-bold text-[#23170a]"
      >
        Aracımı Hesapla →
      </Link>
    </section>
  );
}
