import type { Metadata } from "next";
import Link from "next/link";
import { GUIDES } from "@/lib/guides";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_NAME } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: `Tramer ve Araç Değeri Rehberi | ${SITE_NAME}`,
  description:
    "Tramer nedir, nasıl sorgulanır, aracın değerini ne kadar düşürür? Tramerli rehberleriyle öğrenin; aracınızın güncel değerini ücretsiz hesaplayın.",
  path: "/rehber",
});

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Rehber", href: "/rehber" },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Tramer ve araç değeri rehberi
        </h1>
        <p className="text-sm text-muted-foreground">
          Tramer, kasko değeri ve araç değerleme hakkında bilmeniz gerekenler.
        </p>
      </header>
      <ul className="space-y-3">
        {GUIDES.map((g) => (
          <li key={g.slug}>
            <Link
              href={`/rehber/${g.slug}`}
              prefetch={false}
              className="block rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary"
            >
              <h2 className="text-base font-semibold text-foreground">{g.h1}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{g.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
