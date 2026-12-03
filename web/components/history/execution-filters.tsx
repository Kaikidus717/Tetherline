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

export function ExecutionFilters({
  outcome,
  onOutcomeChange,
  mode,
  onModeChange,
  search,
  onSearchChange,
}: {
  outcome: string;
  onOutcomeChange: (value: string) => void;
  mode: string;
  onModeChange: (value: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="w-[138px] space-y-1">
        <span className="text-[10px] text-faint">Outcome</span>
        <Select value={outcome} onValueChange={onOutcomeChange}>
          <SelectTrigger className="h-11 sm:h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All outcomes</SelectItem>
            <SelectItem value="simulated">Simulated</SelectItem>
            <SelectItem value="executed">Executed</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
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
            placeholder="Signature, record ID, market…"
            className="h-11 pl-8 sm:h-9"
            aria-label="Search execution records"
          />
        </div>
      </div>
    </div>
  );
}
