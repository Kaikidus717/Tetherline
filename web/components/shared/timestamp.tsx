import { formatClock, formatUnixSeconds } from "@/lib/format";
import { cn } from "@/lib/utils";

interface TimestampProps {
  unixSeconds?: number;
  milliseconds?: number;
  showDate?: boolean;
  className?: string;
}

export function Timestamp({
  unixSeconds,
  milliseconds,
  showDate = true,
  className,
}: TimestampProps) {
  const millis = milliseconds ?? (unixSeconds ? unixSeconds * 1000 : Date.now());
  const date = new Date(millis);
  const text = showDate
    ? unixSeconds
      ? formatUnixSeconds(unixSeconds)
      : new Intl.DateTimeFormat("en-US", {
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(date)
    : formatClock(millis);

  return (
    <time
      dateTime={date.toISOString()}
      title={date.toISOString()}
      className={cn("mono text-[11px] text-muted", className)}
    >
      {text}
    </time>
  );
}
