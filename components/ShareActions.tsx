"use client";

import { useState, useSyncExternalStore } from "react";
import { Link2, Download, Share2, Check } from "lucide-react";
import type { Tramer } from "@/lib/api";
import { serializeTramerParams } from "@/lib/share";
import { trackShare } from "@/lib/analytics";
import { Button } from "@/components/ui/button";

type Props = {
  year: number; brandSlug: string; modelSlug: string;
  brandName?: string | null; modelName?: string | null;
  tramers: Tramer[];
  variant?: "buttons" | "icons";
};

// navigator.canShare değeri hiç değişmez; abone olunacak bir şey yok.
function subscribeNever() {
  return () => {};
}

function getServerCanNativeSnapshot() {
  return false;
}

function getCanNativeSnapshot(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [new File([""], "x.png", { type: "image/png" })] })
  );
}

type BaseProps = {
  sharePath: string;
  ogPath: string;
  fileName: string;
  shareTitle: string;
  onTrack: (kind: "link" | "image" | "native") => void;
  variant?: "buttons" | "icons";
};

/** Paylaşım davranışının tamamı (pano fallback zinciri, ertelenmiş revoke'lu
 *  indirme, canShare-kapılı native) — içerikten bağımsız. */
export function ShareActionsBase({ sharePath, ogPath, fileName, shareTitle, onTrack, variant = "buttons" }: BaseProps) {
  const [copied, setCopied] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  // navigator.canShare hidrasyon uyuşmazlığı yaratmasın diye: sunucu anlık
  // görüntüsü hep false, gerçek değer yalnız istemcide okunur.
  const canNative = useSyncExternalStore(
    subscribeNever,
    getCanNativeSnapshot,
    getServerCanNativeSnapshot,
  );

  async function copyLink() {
    const url = `${window.location.origin}${sharePath}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = url; document.body.appendChild(ta); ta.select();
        try {
          // execCommand döner değeri false olabilir — throw ETMEZ, o yüzden
          // kontrol etmezsek başarısız kopyalama sessizce "başarılı" sayılırdı.
          if (!document.execCommand("copy")) throw new Error("execCommand copy failed");
        } finally {
          document.body.removeChild(ta);
        }
      } catch {
        window.prompt("Bağlantıyı kopyalayın:", url);
      }
    }
    setCopied(true);
    onTrack("link");
    setTimeout(() => setCopied(false), 2000);
  }

  // Spec: indirme hatasında inline "tekrar deneyin" uyarısı — düz <a download>
  // hatayı yakalayamaz, fetch-tabanlı programatik indirme kullanılır.
  async function downloadImage() {
    setDownloadError(false);
    try {
      const resp = await fetch(ogPath);
      if (!resp.ok) throw new Error("og fetch failed");
      const url = URL.createObjectURL(await resp.blob());
      const a = document.createElement("a");
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove();
      // Safari: indirme motoru blob'u okumadan revoke edilirse dosya boş iner —
      // revoke'u bir sonraki tick'e ertele.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError(true);
      return;
    }
    onTrack("image");
  }

  async function shareNative() {
    try {
      const resp = await fetch(ogPath);
      if (!resp.ok) throw new Error("og fetch failed");
      const file = new File([await resp.blob()], fileName, { type: "image/png" });
      await navigator.share({
        files: [file],
        title: shareTitle,
        url: `${window.location.origin}${sharePath}`,
      });
      onTrack("native");
    } catch {
      /* kullanıcı iptali ya da geçici hata — sessiz */
    }
  }

  if (variant === "icons") {
    return (
      <div className="flex items-center gap-0.5">
        <Button type="button" variant="ghost" size="icon"
          aria-label={copied ? "Kopyalandı" : "Linki kopyala"} title={copied ? "Kopyalandı" : "Linki kopyala"}
          onClick={copyLink}>
          {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
        </Button>
        <Button type="button" variant="ghost" size="icon"
          aria-label="Görseli indir"
          title={downloadError ? "Görsel alınamadı — lütfen tekrar deneyin" : "Görseli indir"}
          className={downloadError ? "text-destructive" : undefined}
          onClick={downloadImage}>
          <Download aria-hidden="true" />
        </Button>
        {canNative && (
          <Button type="button" variant="ghost" size="icon" aria-label="Paylaş" title="Paylaş" onClick={shareNative}>
            <Share2 aria-hidden="true" />
          </Button>
        )}
        {downloadError && (
          <span aria-live="polite" className="sr-only">
            Görsel alınamadı — lütfen tekrar deneyin.
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
      <Button type="button" variant="outline" size="sm" onClick={copyLink}>
        {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
        {copied ? "Kopyalandı" : "Linki kopyala"}
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={downloadImage}>
        <Download aria-hidden="true" /> Görseli indir
      </Button>
      {canNative && (
        <Button type="button" variant="outline" size="sm" onClick={shareNative}>
          <Share2 aria-hidden="true" /> Paylaş
        </Button>
      )}
      {downloadError && (
        <p className="w-full text-xs text-destructive">Görsel alınamadı — lütfen tekrar deneyin.</p>
      )}
    </div>
  );
}

/** Araç varyantı — mevcut imza korunur; `variant` başlık-yanı ikon görünümüne geçiş sağlar. */
export function ShareActions({ year, brandSlug, modelSlug, brandName, modelName, tramers, variant }: Props) {
  const qs = serializeTramerParams(tramers);
  const labels = { year, brand: brandName, model: modelName, tramerCount: tramers.length };
  return (
    <ShareActionsBase
      sharePath={`/hesapla/${year}/${brandSlug}/${modelSlug}${qs ? `?${qs}` : ""}`}
      ogPath={`/api/og?year=${year}&brand=${brandSlug}&model=${modelSlug}${qs ? `&${qs}` : ""}`}
      fileName={`tramerli-${modelSlug}-${year}.png`}
      shareTitle={`${year} ${brandName ?? ""} ${modelName ?? ""} — Tramerli değeri`}
      onTrack={(k) => trackShare(k, labels)}
      variant={variant}
    />
  );
}
