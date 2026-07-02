"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PROVINCE_PATHS, TURKEY_MAP_VIEWBOX } from "@/components/turkey-map-paths";
import { provinceByCode } from "@/lib/provinces";
import { formatNumber, formatSignedPercent } from "@/lib/format";

type Mode = "mutlak" | "degisim";

/** İl path'i `data`'da yoksa (veri henüz gelmemiş) kullanılan açık gri — tıklanabilir kalır. */
const NEUTRAL_FILL = "#DCE1E9";

/** Mutlak mod: 5 kademeli navy koyuluk (quantile) — koyuluk artan değerle artar. */
const ABS_SCALE = ["#D8E0EC", "#A9BCD6", "#6E88B3", "#33517F", "#0A1D33"];

/** Değişim modu: diverging kırmızı(−) → gri(≈0) → yeşil(+), 5 kademe. */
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

/**
 * Choropleth Türkiye haritası + seçim kartı. `data`/`prevData` il koduna (TÜİK
 * REF_AREA) göre son iki dönemin devir sayılarıdır. Harita SEO/a11y açısından
 * dekoratif katmandır (`aria-hidden`); gerçek gezinme altındaki server tablo
 * ve seçim kartındaki linktendir.
 */
export function TurkeyMap({
  data,
  prevData,
  initialMode = "mutlak",
}: {
  data: Record<string, number>;
  prevData: Record<string, number>;
  initialMode?: Mode;
}) {
  const hasPrev = Object.keys(prevData).length > 0;
  const [mode, setMode] = useState<Mode>(hasPrev ? initialMode : "mutlak");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const visibleCode = hovered ?? selected;

  const sortedValues = useMemo(
    () =>
      Object.values(data)
        .filter((v) => Number.isFinite(v))
        .sort((a, b) => a - b),
    [data]
  );
  const absBreaks = useMemo(() => quantileBreakpoints(sortedValues, 5), [sortedValues]);

  const fillFor = (code: string): string => {
    if (!(code in data)) return NEUTRAL_FILL;
    if (mode === "mutlak") {
      return ABS_SCALE[quantileIndex(sortedValues, data[code], 5)];
    }
    const prev = prevData[code];
    if (!prev) return DIVERGING_SCALE[DIVERGING_NEUTRAL_INDEX];
    const ratio = (data[code] - prev) / prev;
    return DIVERGING_SCALE[divergingIndex(ratio)];
  };

  const absLegend = ABS_SCALE.map((color, i) => ({
    color,
    label:
      absBreaks.length === 6
        ? `${formatNumber(absBreaks[i])} – ${formatNumber(absBreaks[i + 1])}`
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
  const legend = mode === "mutlak" ? absLegend : divergingLegend;

  const visibleProvince = visibleCode ? provinceByCode.get(visibleCode) : undefined;
  const visibleValue = visibleCode ? data[visibleCode] : undefined;
  const visiblePrev = visibleCode ? prevData[visibleCode] : undefined;
  const visibleMom =
    visibleValue !== undefined && visiblePrev ? (visibleValue - visiblePrev) / visiblePrev : null;

  return (
    <div>
      {hasPrev && (
        <div className="flex justify-center">
          <div className="inline-flex gap-1 rounded-full border border-border bg-card p-1">
            <button
              type="button"
              aria-pressed={mode === "mutlak"}
              className={segmentedBtn(mode === "mutlak")}
              onClick={() => setMode("mutlak")}
            >
              Devir sayısı
            </button>
            <button
              type="button"
              aria-pressed={mode === "degisim"}
              className={segmentedBtn(mode === "degisim")}
              onClick={() => setMode("degisim")}
            >
              Aylık değişim
            </button>
          </div>
        </div>
      )}

      <p className="sr-only">81 ilin son ay devir haritası; ayrıntılar aşağıdaki tabloda.</p>
      <svg
        aria-hidden="true"
        data-mode={mode}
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
          {visibleValue === undefined ? (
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
                    (visibleMom < 0 ? "text-destructive" : "text-emerald-600")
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
