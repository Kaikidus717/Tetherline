import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border px-1.5 py-0.5 text-[10px] font-medium",
  {
    variants: {
      variant: {
        accent: "border-accent/35 bg-accent/[0.08] text-accent",
        danger: "border-danger/40 bg-danger/[0.08] text-danger",
        warning: "border-warning/40 bg-warning/[0.08] text-warning",
        muted: "border-line bg-elevated/70 text-muted",
        purple: "border-solana/35 bg-solana/[0.08] text-[#c39bff]",
        blue: "border-deepblue/60 bg-deepblue/20 text-blue-bright",
        outline: "border-line-strong bg-transparent text-ink",
      },
    },
    defaultVariants: {
      variant: "muted",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
