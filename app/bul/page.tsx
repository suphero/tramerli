import type { Metadata } from "next";
import Link from "next/link";
import { FINDER_PRESETS } from "@/lib/presets";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Araç Bulucu — Değerine Göre Araç Listeleri | ${SITE_NAME}`,
  description:
    "TSB güncel değer verisiyle hazırlanmış araç listeleri: reel değerini koruyan, değer kaybeden, en yüksek ve en düşük değerli araçlar.",
  alternates: { canonical: "/bul" },
};

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Araç Bulucu", href: "/bul" },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Araç Bulucu</h1>
        <p className="text-sm text-muted-foreground">
          Bir kritere tıkla, TSB güncel değer verisiyle hazırlanmış listeyi gör.
        </p>
      </header>
      <ol className="overflow-hidden rounded-xl border border-border bg-card">
        {FINDER_PRESETS.map((p, i) => (
          <li key={p.slug}>
            <Link
              href={`/bul/${p.slug}`}
              className="flex items-center gap-3.5 border-b border-border p-4 transition-colors last:border-b-0 hover:bg-muted"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-secondary text-sm font-bold text-primary">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{p.menuTitle}</span>
                  <span
                    className={
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase " +
                      (p.axis === "reel"
                        ? "bg-[#E6F1EB] text-[#1F7A54]"
                        : "bg-accent text-accent-foreground")
                    }
                  >
                    {p.axis}
                  </span>
                </span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{p.menuDesc}</span>
                <span className="mt-1 block font-mono text-[11.5px] text-gold-deep">
                  /bul/{p.slug}
                </span>
              </span>
              <span aria-hidden="true" className="text-xl text-muted-foreground">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="px-1 text-xs text-muted-foreground">
        Listeler aylık TSB güncellemesiyle tazelenir; sıralamadır, satılık ilan değildir.
      </p>
    </main>
  );
}
