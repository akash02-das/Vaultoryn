"use client";

import { CalendarDays } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { FieldNote, type FieldProps } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDate, fromIsoDate, toIsoDate } from "@/lib/format-date";

/** A date field backed by a calendar. Values are plain YYYY-MM-DD strings, with no timezones. */
export function DatePicker({
  label,
  error,
  hint,
  value,
  max,
  onChange,
}: FieldProps & { value: string; max: string; onChange: (value: string) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const selected = value ? fromIsoDate(value) : undefined;
  const last = fromIsoDate(max);
  const dayBefore = new Date(last.getFullYear(), last.getMonth(), last.getDate() - 1);
  const choose = (date: Date) => {
    onChange(toIsoDate(date));
    setOpen(false);
  };

  return (
    <div className="space-y-1.5">
      <label id={`${id}-label`} htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            variant="secondary"
            aria-labelledby={`${id}-label ${id}`}
            aria-describedby={error || hint ? `${id}-note` : undefined}
            aria-invalid={error ? true : undefined}
            className="w-full justify-between font-normal aria-invalid:border-expense"
          >
            {value ? formatDate(value) : "Choose a date"}
            <CalendarDays aria-hidden className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label={`Choose: ${label}`} align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            captionLayout="dropdown"
            selected={selected}
            defaultMonth={selected ?? last}
            startMonth={new Date(1970, 0)}
            endMonth={last}
            disabled={{ after: last }}
            onSelect={(date) => date && choose(date)}
            autoFocus
          />
          <div className="flex gap-2 border-t border-border p-3">
            <Button size="sm" variant="secondary" className="flex-1" onClick={() => choose(last)}>
              Today
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="flex-1"
              onClick={() => choose(dayBefore)}
            >
              Yesterday
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <FieldNote id={`${id}-note`} error={error} hint={hint} />
    </div>
  );
}
