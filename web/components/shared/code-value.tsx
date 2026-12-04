import { CopyButton } from "./copy-button";
import { cn } from "@/lib/utils";

interface CodeValueProps {
  value: string;
  className?: string;
  copy?: boolean;
  label?: string;
  truncate?: boolean;
}

export function CodeValue({ value, className, copy = true, label, truncate = false }: CodeValueProps) {
  return (
    <span className={cn("inline-flex w-full min-w-0 max-w-full items-center gap-1.5", className)}>
      <span
        className={cn(
          "mono min-w-0 flex-1 text-[11px] text-ink",
          truncate ? "truncate" : "break-all",
        )}
        title={value}
      >
        {value}
      </span>
      {copy ? <CopyButton value={value} label={label ?? `Copy ${value}`} /> : null}
    </span>
  );
}
