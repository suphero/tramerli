"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";
import { Button } from "@/components/ui/button";

const EMPTY: VehicleSelection = {
  brandCode: null,
  modelCode: null,
  year: null,
  brandSlug: null,
  modelSlug: null,
  brandName: null,
  modelName: null,
};

export function VehicleQuickForm() {
  const router = useRouter();
  const [sel, setSel] = useState<VehicleSelection>(EMPTY);
  const [pending, setPending] = useState(false);

  const ready =
    sel.year !== null && sel.brandSlug !== null && sel.modelSlug !== null;

  function onCalculate() {
    if (!ready) return;
    setPending(true);
    router.push(`/hesapla/${sel.year}/${sel.brandSlug}/${sel.modelSlug}`);
  }

  return (
    <div className="space-y-3">
      <VehicleSelect onChange={setSel} />
      <Button
        onClick={onCalculate}
        disabled={!ready || pending}
        className="h-12 w-full text-base shadow-[0_6px_16px_rgba(30,58,95,0.18)]"
      >
        {pending ? "Hesaplanıyor…" : "Hesapla"}
      </Button>
      {!ready && (
        <p className="text-center text-xs text-muted-foreground">
          Önce aracınızı seçin
        </p>
      )}
    </div>
  );
}
