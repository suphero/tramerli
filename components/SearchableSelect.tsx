"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export type SearchableOption = { code: number; name: string };

// Combining diacritical marks (U+0300–U+036F), built from a string so no
// invisible combining characters end up in this source file.
const COMBINING_MARKS = new RegExp("[\\u0300-\\u036f]", "g");

/**
 * Folds a string to a forgiving, locale-aware comparison key:
 * lower-cased with Turkish rules (I→ı→i, İ→i) and diacritics stripped, so
 * "mer" matches "Mercedes" and "sko" matches "Škoda".
 */
function normalize(value: string): string {
  return value
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .normalize("NFD")
    .replace(COMBINING_MARKS, "");
}

function matchesQuery(name: string, query: string): boolean {
  const q = normalize(query.trim());
  if (!q) return true;
  return normalize(name).includes(q);
}

type PanelPosition = {
  left: number;
  width: number;
  top: number | null;
  bottom: number | null;
  maxHeight: number;
};

/**
 * A searchable single-select combobox styled to match {@link NativeSelect}.
 * Filtering is fully client-side over the provided `options`. The dropdown
 * renders in a portal so it is never clipped by an `overflow-hidden` ancestor
 * (e.g. the surrounding Card), and flips above the trigger when space is tight.
 */
export function SearchableSelect({
  ariaLabel,
  options,
  value,
  onChange,
  disabled = false,
  placeholder = "Seçin",
  searchPlaceholder = "Ara…",
  emptyText = "Sonuç yok",
}: {
  ariaLabel: string;
  options: SearchableOption[];
  value: number | null;
  onChange: (code: number | null) => void;
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<PanelPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selected = options.find((o) => o.code === value) ?? null;

  const filtered = useMemo(
    () => options.filter((o) => matchesQuery(o.name, query)),
    [options, query],
  );

  // Position the panel under (or, when space is tight, above) the trigger,
  // using viewport coordinates to pair with `position: fixed`.
  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const gap = 4;
    const spaceBelow = window.innerHeight - r.bottom - gap;
    const spaceAbove = r.top - gap;
    const placeBelow = spaceBelow >= 200 || spaceBelow >= spaceAbove;
    const available = placeBelow ? spaceBelow : spaceAbove;
    setPos({
      left: r.left,
      width: r.width,
      top: placeBelow ? r.bottom + gap : null,
      bottom: placeBelow ? null : window.innerHeight - r.top + gap,
      maxHeight: Math.min(360, Math.max(160, available - 8)),
    });
  }, []);

  // Close when clicking/tapping outside both the trigger and the portal panel.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Keep the panel anchored to the trigger as the page scrolls or resizes.
  useEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, updatePosition]);

  function openPanel() {
    setQuery("");
    setActive(0);
    updatePosition();
    setOpen(true);
  }

  function choose(code: number) {
    onChange(code);
    setOpen(false);
  }

  function onTriggerKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPanel();
    }
  }

  function onInputKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = filtered[active];
      if (o) choose(o.code);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (open) setOpen(false);
          else openPanel();
        }}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          "flex h-11 w-full items-center rounded-[10px] border border-input bg-card px-3 pr-9 text-left text-[15px]",
          "focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15",
          "disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60",
        )}
      >
        <span className={cn("truncate", !selected && "text-muted-foreground")}>
          {selected ? selected.name : placeholder}
        </span>
      </button>

      <svg
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>

      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              left: pos.left,
              width: pos.width,
              top: pos.top ?? undefined,
              bottom: pos.bottom ?? undefined,
              maxHeight: pos.maxHeight,
            }}
            className="z-50 flex flex-col overflow-hidden rounded-[10px] border border-input bg-card shadow-lg"
          >
            <div className="p-2">
              <input
                type="text"
                // Focus the search field as soon as the panel opens.
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder={searchPlaceholder}
                aria-label={`${ariaLabel} ara`}
                aria-controls={listId}
                className={cn(
                  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-[15px] outline-none",
                  "placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15",
                )}
              />
            </div>
            <ul
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              className="min-h-0 flex-1 overflow-auto px-1 pb-1"
            >
              {filtered.length === 0 ? (
                <li className="px-2 py-2 text-sm text-muted-foreground">{emptyText}</li>
              ) : (
                filtered.map((o, i) => {
                  const isSelected = o.code === value;
                  const isActive = i === active;
                  return (
                    <li
                      key={o.code}
                      role="option"
                      aria-selected={isSelected}
                      onPointerEnter={() => setActive(i)}
                      onClick={() => choose(o.code)}
                      className={cn(
                        "cursor-pointer rounded-md px-2 py-2 text-[15px]",
                        isActive && "bg-muted",
                        isSelected && "font-semibold text-primary",
                      )}
                    >
                      {o.name}
                    </li>
                  );
                })
              )}
            </ul>
          </div>,
          document.body,
        )}
    </div>
  );
}
