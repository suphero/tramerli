"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { formatNumber, formatPercent, formatSignedPercent } from "@/lib/format";
import { slugify } from "@/lib/slug";
import type { Snap } from "@/components/TurkeyMap";

// Harita yalnız hub'da kullanılır ve <100KB de olsa gömülü path verisi client
// bundle'ını şişirir — next/dynamic + ssr:false ile tembel yüklenir (spec).
const TurkeyMap = dynamic(() => import("@/components/TurkeyMap").then((m) => m.TurkeyMap), {
  ssr: false,
});

/** Server'ın (ProvinceSection) hazırladığı serializable satır — 81 adet, ada göre tr-TR sıralı.
 *  `kayit`/`likidite` ilgili akış (henüz) yoksa veya dönemler ayrışıyorsa null — tablo "—" gösterir. */
export type ProvinceRow = {
  code: string;
  name: string;
  slug: string;
  value: number | null;
  mom: number | null;
  kayit: number | null;
  likidite: number | null;
};

type SortKey = "name" | "value" | "mom" | "kayit" | "likidite";
type SortDir = "asc" | "desc";

/** İlk tık yönü: ad alfabetik başlar, sayısal kolonlar büyükten küçüğe başlar. */
const DEFAULT_DIR: Record<SortKey, SortDir> = {
  name: "asc",
  value: "desc",
  mom: "desc",
  kayit: "desc",
  likidite: "desc",
};

/**
 * Hub'ın client bileşeni: haritayı tembel yükler, il arama kutusu + sıralanabilir
 * 81 satırlık tabloyu render eder. "use client" bileşenleri de SSR ilk HTML'inde
 * render edildiğinden 81 il linki SEO için ilk yanıtta mevcuttur; arama/sıralama
 * yalnız hydration sonrası state ile çalışır.
 */
export function ProvinceExplorer({
  metrics,
  rows,
}: {
  metrics: { devir: Snap; kayit?: Snap; park?: Snap };
  rows: ProvinceRow[];
}) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(DEFAULT_DIR[key]);
    }
  }

  const visibleRows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    const qAscii = slugify(q);
    const filtered =
      q === ""
        ? rows
        : rows.filter(
            (r) => r.name.toLocaleLowerCase("tr-TR").includes(q) || r.slug.includes(qAscii)
          );
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === "name") return dir * a.name.localeCompare(b.name, "tr-TR");
      const av = a[sortKey];
      const bv = b[sortKey];
      // Verisi olmayan iller yön fark etmeksizin sona; kendi aralarında ada göre.
      if (av === null && bv === null) return a.name.localeCompare(b.name, "tr-TR");
      if (av === null) return 1;
      if (bv === null) return -1;
      return dir * (av - bv);
    });
  }, [rows, query, sortKey, sortDir]);

  const ariaSort = (key: SortKey): "ascending" | "descending" | undefined =>
    sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : undefined;

  const headerBtn =
    "cursor-pointer font-semibold text-muted-foreground hover:text-foreground hover:underline";

  return (
    <div>
      <TurkeyMap metrics={metrics} />
      <div className="mt-4">
        <Input
          type="search"
          aria-label="İl ara"
          placeholder="İl ara…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">81 ilin aylık devir, kayıt ve likidite istatistikleri</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs">
              <th scope="col" aria-sort={ariaSort("name")} className="py-1.5">
                <button type="button" aria-label="İl adına göre sırala" className={headerBtn} onClick={() => toggleSort("name")}>
                  İl
                </button>
              </th>
              <th scope="col" aria-sort={ariaSort("value")} className="py-1.5 text-right">
                <button type="button" aria-label="Devire göre sırala" className={headerBtn} onClick={() => toggleSort("value")}>
                  Devir
                </button>
              </th>
              <th scope="col" aria-sort={ariaSort("mom")} className="py-1.5 text-right">
                <button type="button" aria-label="Değişime göre sırala" className={headerBtn} onClick={() => toggleSort("mom")}>
                  Değişim
                </button>
              </th>
              <th scope="col" aria-sort={ariaSort("kayit")} className="py-1.5 text-right">
                <button type="button" aria-label="Kayıt kolonuna göre sırala" className={headerBtn} onClick={() => toggleSort("kayit")}>
                  Kayıt
                </button>
              </th>
              <th scope="col" aria-sort={ariaSort("likidite")} className="py-1.5 text-right">
                <button type="button" aria-label="Likiditeye göre sırala" className={headerBtn} onClick={() => toggleSort("likidite")}>
                  Likidite
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-3 text-center text-muted-foreground">
                  Sonuç yok
                </td>
              </tr>
            ) : (
              visibleRows.map((r) => (
                <tr key={r.code} className="border-b border-border/60">
                  <td className="py-1.5">
                    <Link
                      href={`/istatistikler/ikinci-el-devir/${r.slug}`}
                      prefetch={false}
                      className="font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {r.name}
                    </Link>
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {r.value !== null ? formatNumber(r.value) : "—"}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {r.mom !== null ? (
                      <span className={r.mom < 0 ? "text-destructive" : "text-[#1F7A54]"}>
                        {formatSignedPercent(r.mom)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {r.kayit !== null ? formatNumber(r.kayit) : "—"}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {r.likidite !== null ? formatPercent(r.likidite) : "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
