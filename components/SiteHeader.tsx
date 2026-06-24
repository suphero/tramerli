import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="h-5 w-5 rounded-full bg-primary" />
          <span className="text-base font-bold tracking-tight">Tramerli</span>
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
