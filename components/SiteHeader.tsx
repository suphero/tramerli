import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="bg-primary text-primary-foreground">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Üst sıra: logo + birincil CTA. İkincil linkler sm+ ekranlarda burada inline. */}
        <div className="flex items-center justify-between py-3.5">
          <Link
            href="/"
            prefetch={false}
            aria-label="Tramerli"
            className="flex items-center gap-2.5 text-xl font-bold tracking-tight transition-opacity hover:opacity-90"
          >
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
              <rect width="32" height="32" rx="7" fill="#fff" />
              <path fill="#102A47" d="M3 19.2 Q3 16.6 5.6 16.4 L8.2 16.4 L10.6 12.6 Q11.1 11.8 12.1 11.8 L17.6 11.8 Q18.7 11.8 19.4 12.7 L21.6 16.4 L24.4 16.7 Q26 17 26 18.8 L26 20.2 Q26 21.1 25.1 21.1 L3.9 21.1 Q3 21.1 3 20.2 Z" />
              <path fill="#fff" d="M11.7 13.2 L10.1 16 L14 16 L14 13.2 Z" />
              <path fill="#fff" d="M15.3 13.2 L15.3 16 L19.4 16 L18 13.2 Z" />
              <circle cx="9.2" cy="21.1" r="2.9" fill="#102A47" />
              <circle cx="19.6" cy="21.1" r="2.9" fill="#102A47" />
              <circle cx="9.2" cy="21.1" r="1.25" fill="#fff" />
              <circle cx="19.6" cy="21.1" r="1.25" fill="#fff" />
              <polygon points="23,5.6 23.92,9.66 26.14,8.46 25.34,10.85 29.24,11.1 25.66,12.67 27,14.51 24.74,14.27 25.26,18.4 23,14.9 21.37,16.67 21.26,14.27 17.57,15.33 20.34,12.67 17.93,11.31 20.66,10.85 19.18,7.65 22.08,9.66" fill="#C2912F" />
            </svg>
            <span>Tramer<span className="text-gold">li</span></span>
          </Link>
          <nav className="flex items-center gap-3 sm:gap-4">
            <Link
              href="/bul"
              prefetch={false}
              className="hidden text-sm font-medium text-primary-foreground/80 transition-colors hover:text-primary-foreground sm:inline"
            >
              Piyasa
            </Link>
            <span aria-hidden="true" className="hidden h-4 w-px bg-primary-foreground/25 sm:inline-block" />
            <Link
              href="/rehber"
              prefetch={false}
              className="hidden text-sm font-medium text-primary-foreground/80 transition-colors hover:text-primary-foreground sm:inline"
            >
              Rehber
            </Link>
            <Link
              href="/hesapla"
              prefetch={false}
              className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold whitespace-nowrap text-gold-foreground transition-colors hover:bg-gold-deep hover:text-white sm:ml-1"
            >
              Ücretsiz Hesapla
            </Link>
          </nav>
        </div>

        {/* Mobil ikinci katman: ikincil nav şeridi (sm+ ekranlarda üst sırada olduğundan gizli). */}
        <nav className="flex items-center gap-4 border-t border-primary-foreground/15 py-2.5 text-sm sm:hidden">
          <Link
            href="/bul"
            prefetch={false}
            className="font-medium text-primary-foreground/80 transition-colors hover:text-primary-foreground"
          >
            Piyasa
          </Link>
          <span aria-hidden="true" className="h-3.5 w-px bg-primary-foreground/25" />
          <Link
            href="/rehber"
            prefetch={false}
            className="font-medium text-primary-foreground/80 transition-colors hover:text-primary-foreground"
          >
            Rehber
          </Link>
        </nav>
      </div>
    </header>
  );
}
