import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: ReactNode;
  accent?: "brand" | "cyan" | "emerald" | "amber";
}

const accents = {
  brand: "border-brand/20 bg-brand/10 text-violet-300",
  cyan: "border-cyan-400/20 bg-cyan-400/10 text-cyan-300",
  emerald: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
  amber: "border-amber-400/20 bg-amber-400/10 text-amber-300",
};

export function StatCard({ label, value, hint, icon, accent = "brand" }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">{label}</p>
          <p className="text-2xl font-semibold tracking-tight text-ink">{value}</p>
        </div>
        <div
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-xl border [&>svg]:h-4 [&>svg]:w-4",
            accents[accent],
          )}
        >
          {icon}
        </div>
      </div>
      {hint ? <p className="mt-3 text-[11px] leading-relaxed text-muted">{hint}</p> : null}
    </div>
  );
}
