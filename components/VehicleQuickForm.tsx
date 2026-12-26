"use client";

import { useEffect, useState } from "react";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";

export function VehicleQuickForm() {
  const [pending, setPending] = useState(false);

  // Geri tuşunda tarayıcı sayfayı bırakıldığı hâliyle gösterebilir; yeni seçim yapılabilsin.
  useEffect(() => {
    const reset = () => setPending(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  // Seçim sırası yıl → marka → model olduğu için tam seçim ancak model
  // seçildiğinde oluşur. O an doğrudan hesapla sayfasına yönlendiriyoruz;
  // ayrı bir "Hesapla" butonuna gerek yok.
  function onSelect(sel: VehicleSelection) {
    const ready =
      sel.year !== null && sel.brandSlug !== null && sel.modelSlug !== null;
    // Süren geçiş yeni seçimi engellemez: ziyaretçi yüklemeyi durdurduysa tarayıcı bunu bildirmez.
    // Yeni geçiş sürenin yerine geçer.
    setPending(ready);
    if (!ready) return;
    // router.push önce RSC ister; Blood onu vermez ve sayfa ikinci kez istenir.
    window.location.assign(`/hesapla/${sel.year}/${sel.brandSlug}/${sel.modelSlug}`);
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
