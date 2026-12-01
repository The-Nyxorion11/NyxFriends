import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, hint, error, className, children }: FieldProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] leading-relaxed text-red-300">{error}</p>
      ) : hint ? (
        <p className="text-[11px] leading-relaxed text-faint">{hint}</p>
      ) : null}
    </div>
  );
}
