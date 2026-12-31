export type Option = {
  value: string;
  label: string;
  disabled?: boolean;
  /** Heading it is listed under. Options of one group must be next to each other. */
  group?: string;
};

/** Both list libraries treat "" as "nothing chosen", but some lists offer it, such as "All". */
export const toItem = (value: string) => value || "__empty__";
export const fromItem = (value: string) => (value === "__empty__" ? "" : value);

export function grouped(options: Option[]) {
  const groups: { heading?: string; options: Option[] }[] = [];
  for (const option of options) {
    const last = groups.at(-1);
    if (last && last.heading === option.group) last.options.push(option);
    else groups.push({ heading: option.group, options: [option] });
  }
  return groups;
}

export const triggerClass =
  "flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-control border border-input bg-card px-3 text-left text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-expense data-placeholder:text-muted-foreground";

/** The floating list: below its field, flipping up only when there is no room. */
export const listClass =
  "z-50 overflow-hidden rounded-control border border-border bg-popover text-popover-foreground shadow-lg data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95";
