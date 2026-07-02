"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";
import { Input } from "@/components/ui/input";

// Harita yalnız hub'da kullanılır ve <100KB de olsa gömülü path verisi client
// bundle'ını şişirir — next/dynamic + ssr:false ile tembel yüklenir (spec).
const TurkeyMap = dynamic(() => import("@/components/TurkeyMap").then((m) => m.TurkeyMap), {
  ssr: false,
});

/**
 * Hub'ın client sarmalayıcısı: haritayı tembel yükler + il arama kutusunu
 * barındırır. `children` (server-render 81 satırlık tablo) SEO için baştan
 * itibaren HTML'de mevcut kalır — arama yalnız DOM'daki `data-name` taşıyan
 * satırların `hidden` sınıfını değiştirir, veri kopyalanmaz.
 */
export function ProvinceExplorer({
  data,
  prevData,
  children,
}: {
  data: Record<string, number>;
  prevData: Record<string, number>;
  children: React.ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  function handleSearch(e: React.ChangeEvent<HTMLInputElement>) {
    const query = e.target.value.trim().toLocaleLowerCase("tr-TR");
    const rows = listRef.current?.querySelectorAll<HTMLElement>("[data-name]");
    rows?.forEach((row) => {
      const name = (row.dataset.name ?? "").toLocaleLowerCase("tr-TR");
      row.classList.toggle("hidden", query !== "" && !name.includes(query));
    });
  }

  return (
    <div>
      <TurkeyMap data={data} prevData={prevData} />
      <div className="mt-4">
        <Input type="search" aria-label="İl ara" placeholder="İl ara…" onChange={handleSearch} />
      </div>
      <div ref={listRef} className="mt-3">
        {children}
      </div>
    </div>
  );
}
