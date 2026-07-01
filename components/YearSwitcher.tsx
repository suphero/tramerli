import Link from "next/link";

/**
 * Compact inline "other years" switcher shared by the vehicle (leaf) and brand
 * hub pages. Renders a small label + year pills in a single wrapping row; the
 * current year is a filled, non-link pill. Returns null when there is nothing
 * to switch to (0 or 1 year). All years render as real anchors (crawlable).
 */
export function YearSwitcher({
  years,
  current,
  hrefForYear,
  label = "Diğer yıllar",
}: {
  years: number[] | undefined;
  current: number;
  hrefForYear: (year: number) => string;
  label?: string;
}) {
  if (!years || years.length <= 1) return null;
  const sorted = [...years].sort((a, b) => b - a);
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
      <span className="mr-0.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {sorted.map((y) =>
        y === current ? (
          <span
            key={y}
            aria-current="page"
            className="inline-block rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground"
          >
            {y}
          </span>
        ) : (
          <Link
            key={y}
            href={hrefForYear(y)}
            prefetch={false}
            className="inline-block rounded-md border border-border bg-card px-2 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            {y}
          </Link>
        ),
      )}
    </nav>
  );
}
