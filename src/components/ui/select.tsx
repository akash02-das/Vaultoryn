"use client";

import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Select as Primitive } from "radix-ui";
import { fromItem, grouped, listClass, toItem, triggerClass, type Option } from "./options";

/** A short list of choices. For long ones use the searchable `Combobox`. */
export function SelectControl({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  ...trigger
}: {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  ref?: React.Ref<HTMLButtonElement>;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const known = options.some((o) => o.value === value);
  return (
    <Primitive.Root
      value={known ? toItem(value) : ""}
      // It reports "" when its hidden native control is reset, which is never a choice.
      onValueChange={(next) => next && onChange(fromItem(next))}
      disabled={disabled}
    >
      <Primitive.Trigger {...trigger} data-value={value} className={triggerClass}>
        <span className="min-w-0 truncate">
          <Primitive.Value placeholder={placeholder} />
        </span>
        <Primitive.Icon asChild>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          side="bottom"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className={`${listClass} max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) origin-(--radix-select-content-transform-origin)`}
        >
          <Primitive.ScrollUpButton className="flex justify-center py-1">
            <ChevronUp aria-hidden className="size-4" />
          </Primitive.ScrollUpButton>
          <Primitive.Viewport className="p-1">
            {grouped(options).map((group) => (
              <Primitive.Group key={group.heading ?? group.options[0]!.value}>
                {group.heading && (
                  <Primitive.Label className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                    {group.heading}
                  </Primitive.Label>
                )}
                {group.options.map((option) => (
                  <Primitive.Item
                    key={option.value}
                    value={toItem(option.value)}
                    data-option={option.value}
                    disabled={option.disabled}
                    className="flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                  >
                    <Primitive.ItemText>{option.label}</Primitive.ItemText>
                    <Primitive.ItemIndicator>
                      <Check aria-hidden className="size-4 text-primary" />
                    </Primitive.ItemIndicator>
                  </Primitive.Item>
                ))}
              </Primitive.Group>
            ))}
          </Primitive.Viewport>
          <Primitive.ScrollDownButton className="flex justify-center py-1">
            <ChevronDown aria-hidden className="size-4" />
          </Primitive.ScrollDownButton>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
