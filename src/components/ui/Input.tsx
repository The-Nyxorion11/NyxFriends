import { forwardRef, type InputHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          "h-10 w-full rounded-lg border border-line bg-canvas/60 px-3 text-sm text-ink shadow-inner",
          "placeholder:text-faint",
          "transition-colors focus:border-brand/50 focus:outline-none focus:ring-2 focus:ring-brand/20",
          "disabled:cursor-not-allowed disabled:opacity-60",
          "aria-[invalid=true]:border-danger/50 aria-[invalid=true]:focus:ring-danger/20",
          className,
        )}
        {...props}
      />
    );
  },
);
