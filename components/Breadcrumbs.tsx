import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { SITE_URL } from "@/lib/site";

export type Crumb = { name: string; href: string };

/** Blood'ın da yanıtladığı sayfalar: <Link>'in istediği RSC yanıtını vermez, <a> ile açılırlar. */
const BLOOD_PAGE = /^\/hesapla\/\d+\/./;

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.href}`,
    })),
  };
  return (
    <nav aria-label="breadcrumb" className="text-xs text-muted-foreground">
      <JsonLd data={jsonLd} />
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={c.href} className="flex items-center gap-1.5">
              {last ? (
                <span aria-current="page" className="text-foreground">{c.name}</span>
              ) : BLOOD_PAGE.test(c.href) ? (
                <a className="hover:text-foreground" href={c.href}>{c.name}</a>
              ) : (
                <Link href={c.href} prefetch={false} className="hover:text-foreground">{c.name}</Link>
              )}
              {!last && <span aria-hidden="true">›</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
