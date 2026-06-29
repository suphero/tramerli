"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";

export function VehicleQuickForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  // Seçim sırası yıl → marka → model olduğu için tam seçim ancak model
  // seçildiğinde oluşur. O an doğrudan hesapla sayfasına yönlendiriyoruz;
  // ayrı bir "Hesapla" butonuna gerek yok.
  function onSelect(sel: VehicleSelection) {
    const ready =
      sel.year !== null && sel.brandSlug !== null && sel.modelSlug !== null;
    if (!ready || pending) return;
    setPending(true);
    router.push(`/hesapla/${sel.year}/${sel.brandSlug}/${sel.modelSlug}`);
  }

  return (
    <div className="space-y-3">
      <VehicleSelect onChange={onSelect} />
      {pending ? (
        <p className="text-center text-sm text-muted-foreground" role="status">
          Hesaplanıyor…
        </p>
      ) : (
        <p className="text-center text-xs text-muted-foreground">
          Model seçtiğinizde değerleme sayfası otomatik açılır.
        </p>
      )}
    </div>
  );
}
