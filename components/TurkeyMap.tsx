"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PROVINCE_PATHS, TURKEY_MAP_VIEWBOX } from "@/components/turkey-map-paths";
import { provinceByCode } from "@/lib/provinces";
import { formatNumber, formatPercent, formatPeriod, formatSignedPercent } from "@/lib/format";

/** Bir metriğin (devir/kayıt/park) son iki dönemlik anlık görüntüsü. */
export type Snap = {
  data: Record<string, number>;
  prevData: Record<string, number>;
  period: number;
};

type MetricKey = "devir" | "kayit" | "likidite";
/** İkincil görünüm — yalnız devir/kayıt metriklerinde: ham sayı ya da aylık değişim. */
type View = "mutlak" | "degisim";

/** İl path'i ilgili metrikte yoksa (veri henüz gelmemiş) kullanılan açık gri — tıklanabilir kalır. */
const NEUTRAL_FILL = "#DCE1E9";

/** Mutlak/likidite: 5 kademeli navy koyuluk (quantile) — koyuluk artan değerle artar. */
const ABS_SCALE = ["#D8E0EC", "#A9BCD6", "#6E88B3", "#33517F", "#0A1D33"];

/** Değişim görünümü: diverging kırmızı(−) → gri(≈0) → yeşil(+), 5 kademe. */
const DIVERGING_SCALE = ["#C02A37", "#E7959C", "#DCE1E9", "#8FCDAE", "#1F7A54"];
const DIVERGING_NEUTRAL_INDEX = 2;
/** Aylık değişim eşikleri (oran): < -%10, -%10..-%2, -%2..+%2 (≈0), +%2..+%10, > +%10. */
const DIVERGING_BREAKS = [-0.1, -0.02, 0.02, 0.1];

function divergingIndex(ratio: number): number {
  if (ratio < DIVERGING_BREAKS[0]) return 0;
  if (ratio < DIVERGING_BREAKS[1]) return 1;
  if (ratio <= DIVERGING_BREAKS[2]) return 2;
  if (ratio <= DIVERGING_BREAKS[3]) return 3;
  return 4;
}

/** `sorted` (asc) içinde `value`'ye kadar (dahil) kaç eleman var — quantile kademesi için rütbe. */
function rankOf(sorted: number[], value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function quantileIndex(sorted: number[], value: number, steps: number): number {
  if (sorted.length === 0) return 0;
  const rank = rankOf(sorted, value);
  const idx = Math.floor(((rank - 1) / sorted.length) * steps);
  return Math.min(steps - 1, Math.max(0, idx));
}

/** `steps + 1` sınır değeri: [min, q1, q2, q3, q4, max] — legend etiketleri için. */
function quantileBreakpoints(sorted: number[], steps: number): number[] {
  if (sorted.length === 0) return [];
  const n = sorted.length;
  const breaks = [sorted[0]];
  for (let i = 1; i < steps; i++) {
    const idx = Math.min(n - 1, Math.max(0, Math.ceil((n * i) / steps) - 1));
    breaks.push(sorted[idx]);
  }
  breaks.push(sorted[n - 1]);
  return breaks;
}

const segmentedBtn = (active: boolean) =>
  "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors " +
  (active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-secondary/60");

const METRIC_LABEL: Record<MetricKey, string> = {
  devir: "Devir",
  kayit: "Kayıt",
  likidite: "Likidite",
};

/** Ekran okuyucu özeti — seçili metriğe göre değişir (harita kendisi `aria-hidden`). */
const SR_SUMMARY: Record<MetricKey, string> = {
  devir: "81 ilin son ay devir haritası; ayrıntılar aşağıdaki tabloda.",
  kayit: "81 ilin son ay kayıt haritası; ayrıntılar aşağıdaki tabloda.",
  likidite: "81 ilin son ay likidite haritası; ayrıntılar aşağıdaki tabloda.",
};

/**
 * Choropleth Türkiye haritası + seçim kartı. `metrics.devir` her zaman gelir;
 * `kayit` verisi yoksa Kayıt butonu, `park` verisi yoksa VEYA park'ın dönemi
 * devir'inkiyle uyuşmuyorsa Likidite butonu hiç render edilmez (degrade —
 * dürüstlük kuralı koddadır, varsayım değil). Tek metrik kalırsa (yalnız
 * devir) birincil buton çubuğu da gizlenir. Likidite = devir/park oranı;
 * tek-yön quantile skala + `formatPercent` legend. Harita SEO/a11y açısından
 * dekoratif katmandır (`aria-hidden`); gerçek gezinme altındaki server tablo
 * ve seçim kartındaki linktendir.
 */
export function TurkeyMap({
  metrics,
  initialMetric = "devir",
}: {
  metrics: { devir: Snap; kayit?: Snap; park?: Snap };
  initialMetric?: MetricKey;
}) {
  const likiditeVisible = !!metrics.park && metrics.park.period === metrics.devir.period;
  const visibleMetrics: MetricKey[] = [
    "devir",
    ...(metrics.kayit ? (["kayit"] as const) : []),
    ...(likiditeVisible ? (["likidite"] as const) : []),
  ];

  const [metric, setMetric] = useState<MetricKey>(
    visibleMetrics.includes(initialMetric) ? initialMetric : "devir"
  );
  const [view, setView] = useState<View>("mutlak");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const visibleCode = hovered ?? selected;

  // "likidite" için ayrı bir Snap yok (devir/park'tan türetilir) — devir/kayit için
  // kayıt henüz yoksa (buton görünmüyor olsa da) devir'e düşer, hook sırası bozulmaz.
  const activeSnap: Snap | null =
    metric === "likidite" ? null : metric === "kayit" ? (metrics.kayit ?? metrics.devir) : metrics.devir;
  const hasPrevActive = activeSnap ? Object.keys(activeSnap.prevData).length > 0 : false;
  const effectiveView: View = hasPrevActive ? view : "mutlak";
  const showSecondary = metric !== "likidite" && hasPrevActive;

  const likiditeData = useMemo(() => {
    if (!metrics.park) return {};
    const result: Record<string, number> = {};
    for (const code of Object.keys(metrics.devir.data)) {
      const parkValue = metrics.park.data[code];
      if (parkValue && parkValue > 0) {
        result[code] = metrics.devir.data[code] / parkValue;
      }
    }
    return result;
  }, [metrics.devir.data, metrics.park]);

  const scaleData: Record<string, number> = metric === "likidite" ? likiditeData : activeSnap!.data;
  const sortedValues = useMemo(
    () =>
      Object.values(scaleData)
        .filter((v) => Number.isFinite(v))
        .sort((a, b) => a - b),
    [scaleData]
  );
  const absBreaks = useMemo(() => quantileBreakpoints(sortedValues, 5), [sortedValues]);

  const fillFor = (code: string): string => {
    if (metric === "likidite") {
      const v = likiditeData[code];
      if (v === undefined) return NEUTRAL_FILL;
      return ABS_SCALE[quantileIndex(sortedValues, v, 5)];
    }
    const snap = activeSnap!;
    if (!(code in snap.data)) return NEUTRAL_FILL;
    if (effectiveView === "mutlak") {
      return ABS_SCALE[quantileIndex(sortedValues, snap.data[code], 5)];
    }
    const prev = snap.prevData[code];
    if (!prev) return DIVERGING_SCALE[DIVERGING_NEUTRAL_INDEX];
    const ratio = (snap.data[code] - prev) / prev;
    return DIVERGING_SCALE[divergingIndex(ratio)];
  };

  const absLegend = ABS_SCALE.map((color, i) => ({
    color,
    label:
      absBreaks.length === 6
        ? `${formatNumber(absBreaks[i])} – ${formatNumber(absBreaks[i + 1])}`
        : "—",
  }));
  const likiditeLegend = ABS_SCALE.map((color, i) => ({
    color,
    label:
      absBreaks.length === 6
        ? `${formatPercent(absBreaks[i])} – ${formatPercent(absBreaks[i + 1])}`
        : "—",
  }));
  const divergingLegend = [
    { color: DIVERGING_SCALE[0], label: `< ${formatSignedPercent(DIVERGING_BREAKS[0])}` },
    {
      color: DIVERGING_SCALE[1],
      label: `${formatSignedPercent(DIVERGING_BREAKS[0])} – ${formatSignedPercent(DIVERGING_BREAKS[1])}`,
    },
    { color: DIVERGING_SCALE[2], label: "≈ %0" },
    {
      color: DIVERGING_SCALE[3],
      label: `${formatSignedPercent(DIVERGING_BREAKS[2])} – ${formatSignedPercent(DIVERGING_BREAKS[3])}`,
    },
    { color: DIVERGING_SCALE[4], label: `> ${formatSignedPercent(DIVERGING_BREAKS[3])}` },
  ];
  const legend = metric === "likidite" ? likiditeLegend : effectiveView === "mutlak" ? absLegend : divergingLegend;

  const visibleProvince = visibleCode ? provinceByCode.get(visibleCode) : undefined;
  const visibleValue =
    visibleCode && metric !== "likidite" ? activeSnap!.data[visibleCode] : undefined;
  const visiblePrev =
    visibleCode && metric !== "likidite" ? activeSnap!.prevData[visibleCode] : undefined;
  const visibleMom =
    visibleValue !== undefined && visiblePrev ? (visibleValue - visiblePrev) / visiblePrev : null;
  const visibleLikidite =
    visibleCode && metric === "likidite" ? likiditeData[visibleCode] : undefined;

  const stampPeriod = metric === "likidite" ? metrics.devir.period : activeSnap!.period;

  return (
    <div>
      {visibleMetrics.length > 1 && (
        <div className="flex justify-center">
          <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1">
            {visibleMetrics.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={metric === m}
                className={segmentedBtn(metric === m)}
                onClick={() => setMetric(m)}
              >
                {METRIC_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
      )}

      {showSecondary && (
        <div className="mt-1 flex justify-center">
          <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1">
            <button
              type="button"
              aria-pressed={view === "mutlak"}
              className={segmentedBtn(view === "mutlak")}
              onClick={() => setView("mutlak")}
            >
              Sayı
            </button>
            <button
              type="button"
              aria-pressed={view === "degisim"}
              className={segmentedBtn(view === "degisim")}
              onClick={() => setView("degisim")}
            >
              Aylık değişim
            </button>
          </div>
        </div>
      )}

      <p className="mt-1 text-center text-xs text-muted-foreground">{formatPeriod(stampPeriod)}</p>

      <p className="sr-only">{SR_SUMMARY[metric]}</p>
      <svg
        aria-hidden="true"
        data-mode={metric === "likidite" ? "likidite" : effectiveView}
        data-metric={metric}
        viewBox={TURKEY_MAP_VIEWBOX}
        className="mx-auto mt-4 h-auto w-full max-w-xl"
      >
        {PROVINCE_PATHS.map((p) => {
          const isSelected = selected === p.code;
          return (
            <path
              key={p.code}
              data-code={p.code}
              d={p.d}
              fill={fillFor(p.code)}
              stroke={isSelected ? "#C2912F" : "#FFFFFF"}
              strokeWidth={isSelected ? 2 : 0.5}
              className="cursor-pointer transition-colors"
              onClick={() => setSelected(p.code)}
              onMouseEnter={() => setHovered(p.code)}
              onMouseLeave={() => setHovered(null)}
            />
          );
        })}
      </svg>

      <ul aria-label="Lejant" className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {legend.map((item, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-sm"
              style={{ backgroundColor: item.color }}
            />
            {item.label}
          </li>
        ))}
      </ul>

      {visibleProvince && (
        <div className="mt-4 rounded-2xl border border-border bg-card p-4">
          <p className="text-sm font-semibold text-foreground">{visibleProvince.name}</p>
          {metric === "likidite" ? (
            visibleLikidite === undefined ? (
              <p className="mt-1 text-sm text-muted-foreground">Veri yok</p>
            ) : (
              <p className="mt-1 text-sm text-foreground">
                Aylık devir oranı {formatPercent(visibleLikidite)} (devir ÷ park)
              </p>
            )
          ) : visibleValue === undefined ? (
            <p className="mt-1 text-sm text-muted-foreground">Veri yok</p>
          ) : (
            <div className="mt-1 flex items-baseline gap-2">
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {formatNumber(visibleValue)}
              </p>
              {visibleMom !== null && (
                <span
                  className={
                    "text-sm font-semibold " +
                    (visibleMom < 0 ? "text-destructive" : "text-[#1F7A54]")
                  }
                >
                  {formatSignedPercent(visibleMom)}
                </span>
              )}
            </div>
          )}
          <Link
            href={`/istatistikler/ikinci-el-devir/${visibleProvince.slug}`}
            prefetch={false}
            className="mt-2 inline-block text-sm font-semibold text-primary hover:underline"
          >
            → {visibleProvince.name} sayfası
          </Link>
        </div>
      )}
    </div>
  );
}
