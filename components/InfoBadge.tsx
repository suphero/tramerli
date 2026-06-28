"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Küçük bir rozet; tıklanınca (ya da odaklanınca) altında bir bilgi balonu açar,
 * odak kaybında kapanır. Kaynak/güncellik gibi ikincil bilgileri rozetin
 * arkasına saklamak için kullanılır.
 */
export function InfoBadge({
  label,
  className,
  children,
}: {
  label: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        className={cn(
          "cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold",
          className,
        )}
      >
        {label}
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute right-0 top-full z-20 mt-1 w-64 rounded-lg border border-border bg-card p-3 text-left text-xs font-normal leading-relaxed text-muted-foreground shadow-md"
        >
          {children}
        </span>
      )}
    </span>
  );
}
