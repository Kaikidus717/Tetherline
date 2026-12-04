"use client";

import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const RESULTS = [
  { value: "all", label: "All" },
  { value: "committed", label: "Committed" },
  { value: "rolled_back", label: "Rolled back" },
];

export function ExecutionFilters({
  result,
  onResultChange,
  mode,
  onModeChange,
  search,
  onSearchChange,
}: {
  result: string;
  onResultChange: (value: string) => void;
  mode: string;
  onModeChange: (value: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <span className="text-[10px] text-faint">Result</span>
        <div
          role="group"
          aria-label="Filter by result"
          className="inline-flex rounded-md border border-control/60 bg-surface p-0.5"
        >
          {RESULTS.map((option) => {
            const active = result === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onResultChange(option.value)}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-[3px] px-2.5 text-[11.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-9",
                  active ? "bg-elevated text-ink" : "text-muted hover:text-ink",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="w-[138px] space-y-1">
        <span className="text-[10px] text-faint">Mode</span>
        <Select value={mode} onValueChange={onModeChange}>
          <SelectTrigger className="h-11 sm:h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All modes</SelectItem>
            <SelectItem value="simulate">Simulation</SelectItem>
            <SelectItem value="place">Execution</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-[180px] flex-1 space-y-1">
        <span className="text-[10px] text-faint">Search</span>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-faint"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Signature, reason, price, market…"
            className="h-11 pl-8 sm:h-9"
            aria-label="Search execution records"
          />
        </div>
      </div>
    </div>
  );
}
