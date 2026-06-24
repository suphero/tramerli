import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href="/"
          aria-label="Tramerli"
          className="font-serif text-xl font-semibold tracking-tight text-[#152b46] transition-opacity hover:opacity-80"
        >
          Tramer<span className="italic text-accent-foreground">li</span>
        </Link>
        <Link
          href="/hesapla"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          Hesapla
        </Link>
      </div>
    </header>
  );
}
