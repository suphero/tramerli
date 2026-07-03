import type { BrandModel } from "@/lib/catalog";
import { formatCurrency } from "@/lib/format";

// Satırlar bilinçli olarak next/link DEĞİL düz <a>: her <Link> bir client
// component'tir ve RSC payload'a tek tek serialize edilir — büyük markalarda
// (zirai traktör ~1300, motosiklet ~900 model) bu Worker CPU limitini
// patlatıyordu (Error 1102 exceededCpu). Düz <a> bu maliyeti taşımaz ve
// crawler için aynı derecede geçerli linktir. Eski tasarımdaki client-side
// "Tümünü göster" expander'ı linkleri crawler'dan gizlediği için 50. sıradan
// sonraki modeller iç link alamıyordu (Ahrefs: 3.469 orphan page) — liste
// artık sayfalama ile bölünüyor (bkz. HubPagination) ve her satır ilk
// HTML'de var.
export function HubModelList({
  year,
  brandSlug,
  models,
}: {
  year: number;
  brandSlug: string;
  models: BrandModel[];
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <ol>
        {models.map((m) => (
          <li key={m.slug}>
            <a
              href={`/hesapla/${year}/${brandSlug}/${m.slug}`}
              className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
            >
              <span className="font-medium text-foreground">{m.name}</span>
              <span className="font-semibold tabular-nums text-foreground">{formatCurrency(m.price)}</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}

// Sayfa 1 her zaman TEMİZ base URL'dir (?sayfa=1 diye ikinci bir URL üretme —
// aynı içerik iki URL'de yaşarsa duplicate canonical sinyali doğar).
export function HubPagination({
  basePath,
  current,
  total,
}: {
  basePath: string;
  current: number;
  total: number;
}) {
  if (total <= 1) return null;
  const hrefFor = (p: number) => (p === 1 ? basePath : `${basePath}?sayfa=${p}`);
  return (
    <nav aria-label="Model listesi sayfaları" className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Sayfa
      </span>
      {Array.from({ length: total }, (_, i) => i + 1).map((p) =>
        p === current ? (
          <span
            key={p}
            aria-current="page"
            className="inline-block rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground"
          >
            {p}
          </span>
        ) : (
          <a
            key={p}
            href={hrefFor(p)}
            className="inline-block rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            {p}
          </a>
        ),
      )}
    </nav>
  );
}
