import * as React from "react";

import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        "h-11 w-full rounded-[3px] border border-line bg-raised px-3 text-[13px] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent/70 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-45 aria-[invalid=true]:border-danger/70 aria-[invalid=true]:ring-danger/10 sm:h-10",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
