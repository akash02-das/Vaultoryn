"use client";

import { Command } from "cmdk";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fromItem, grouped, listClass, toItem, triggerClass, type Option } from "./options";

/** Plain "contains", so that results are never surprising. */
const matches = (_value: string, search: string, keywords?: string[]) =>
  (keywords ?? []).join(" ").toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0;

/** A long list of choices with a search box. */
export function ComboboxControl({
  value,
  onChange,
  options,
  placeholder = "Choose",
  searchLabel,
  disabled,
  ...trigger
}: {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  searchLabel: string;
  disabled?: boolean;
  id?: string;
  ref?: React.Ref<HTMLButtonElement>;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);

  return (
    // Modal, so that the list can be scrolled when this sits inside a dialog.
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          // The trigger adds aria-controls when it renders.
          // eslint-disable-next-line jsx-a11y/role-has-required-aria-props
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          data-value={value}
          data-placeholder={chosen ? undefined : ""}
          className={triggerClass}
          {...trigger}
        >
          <span className="min-w-0 truncate">{chosen?.label ?? placeholder}</span>
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        collisionPadding={8}
        aria-label={searchLabel}
        className={`${listClass} w-(--radix-popover-trigger-width) min-w-60 p-0`}
      >
        <Command filter={matches} label={searchLabel} defaultValue={toItem(value)}>
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <Command.Input
              placeholder="Search…"
              className="h-10 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            />
          </div>
          <Command.List className="max-h-[min(16rem,calc(var(--radix-popover-content-available-height)-3rem))] overflow-y-auto p-1">
            <Command.Empty className="px-2 py-4 text-center text-sm text-muted-foreground">
              Nothing matches.
            </Command.Empty>
            {grouped(options).map((group) => (
              <Command.Group
                key={group.heading ?? group.options[0]!.value}
                heading={group.heading}
                className="**:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
              >
                {group.options.map((option) => (
                  <Command.Item
                    key={option.value}
                    value={toItem(option.value)}
                    keywords={[option.label]}
                    disabled={option.disabled}
                    data-option={option.value}
                    onSelect={(next) => {
                      onChange(fromItem(next));
                      setOpen(false);
                    }}
                    className="flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm break-words data-[disabled=true]:opacity-50 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
                  >
                    <span className="min-w-0">{option.label}</span>
                    {option.value === value && (
                      <Check aria-hidden className="size-4 shrink-0 text-primary" />
                    )}
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
