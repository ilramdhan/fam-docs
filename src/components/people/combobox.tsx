"use client";

import { ChevronsUpDownIcon } from "lucide-react";
import { useState } from "react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Searchable single-value picker that also accepts free text. Submits `name=value` via a hidden input. */
export function Combobox({ id, name, options, preferred = [], preferredLabel, value, onChange, maxLength, placeholder, searchLabel, freeLabel, describedBy, display = (v) => v }: {
  id: string; name: string; options: readonly string[]; maxLength: number;
  /** Controlled value. */ value: string; onChange: (v: string) => void;
  /** Listed first under `preferredLabel` (e.g. values already used in this family); removed from `options`. */
  preferred?: readonly string[]; preferredLabel?: string;
  placeholder: string; searchLabel: string; freeLabel: (v: string) => string; describedBy?: string;
  /** Maps a stored value (e.g. a master code) to what the user sees and searches. Default: identity. */
  display?: (v: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const typed = q.trim().slice(0, maxLength);
  const pick = (v: string) => { onChange(v); setOpen(false); };
  const rest = preferred.length ? options.filter((o) => !preferred.includes(o)) : options;
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setQ(""); }}>
      <input type="hidden" name={name} value={value} />
      <PopoverTrigger asChild>
        <button type="button" id={id} role="combobox" aria-expanded={open} aria-haspopup="listbox" aria-controls={`${id}-list`} aria-describedby={describedBy}
          className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 md:text-sm">
          <span className={cn("truncate", !value && "text-muted-foreground")}>{value ? display(value) : placeholder}</span>
          <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
        <Command>
          <CommandInput value={q} onValueChange={setQ} placeholder={searchLabel} aria-label={searchLabel} maxLength={maxLength} />
          <CommandList id={`${id}-list`}>
            <CommandEmpty>{typed ? null : "—"}</CommandEmpty>
            <CommandGroup>
              {typed && !options.includes(typed) && !preferred.includes(typed) && !options.some((o) => display(o).toLowerCase() === typed.toLowerCase()) && <CommandItem value={`__free ${typed}`} className="min-h-11" onSelect={() => pick(typed)}>{freeLabel(typed)}</CommandItem>}
              {value && <CommandItem value="__clear" className="min-h-11 text-muted-foreground" onSelect={() => pick("")}>—</CommandItem>}
            </CommandGroup>
            {preferred.length > 0 && (
              <CommandGroup heading={preferredLabel}>
                {preferred.map((o) => <CommandItem key={`p-${o}`} value={o} className="min-h-11" data-checked={o === value} onSelect={() => pick(o)}>{o}</CommandItem>)}
              </CommandGroup>
            )}
            <CommandGroup>
              {rest.map((o) => <CommandItem key={o} value={display(o)} className="min-h-11" data-checked={o === value} onSelect={() => pick(o)}>{display(o)}</CommandItem>)}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
