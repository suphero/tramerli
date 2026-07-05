import Link from "next/link";
import { getBasisSwitch } from "@/lib/presets";

/** Reel aile sayfalarında Enflasyon|USD merceği: yönü (koruyan/kaybeden) koruyarak
 *  kardeş slug'a <Link> ile geçiş. Her hedef indekslenebilir gerçek bir URL'dir. */
export function BasisSwitch({ slug }: { slug: string }) {
  const options = getBasisSwitch(slug);
  if (!options) return null;
  return (
    <div className="flex justify-center">
      <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1" role="group" aria-label="Değer merceği">
        {options.map((o) => (
          <Link
            key={o.basis}
            href={`/bul/${o.slug}`}
            prefetch={false}
            aria-current={o.active ? "page" : undefined}
            className={
              "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors " +
              (o.active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-secondary/60")
            }
          >
            {o.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
