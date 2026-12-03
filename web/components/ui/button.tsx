import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[3px] border text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        primary:
          "border-accent bg-accent text-[#06120f] hover:border-[#45e7c2] hover:bg-[#45e7c2] active:bg-accent-dim",
        secondary:
          "border-line-strong bg-elevated/70 text-ink hover:border-line-strong hover:bg-elevated",
        outline:
          "border-line bg-transparent text-ink hover:border-line-strong hover:bg-elevated/60",
        ghost:
          "border-transparent bg-transparent text-muted hover:bg-elevated/70 hover:text-ink",
        danger:
          "border-danger/45 bg-danger/[0.08] text-danger hover:border-danger/70 hover:bg-danger/[0.14]",
        link: "border-transparent bg-transparent p-0 text-accent underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-4 sm:h-9 sm:px-3.5",
        sm: "h-11 px-3 text-[12px] sm:h-8 sm:px-2.5 sm:text-[11px]",
        lg: "h-11 px-5 text-[13px]",
        icon: "h-11 w-11 p-0 sm:h-9 sm:w-9",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, asChild = false, loading = false, disabled, children, ...props },
    ref,
  ) => {
    if (asChild) {
      return (
        <Slot
          className={cn(buttonVariants({ variant, size, className }))}
          ref={ref}
          {...props}
        >
          {children}
        </Slot>
      );
    }
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
