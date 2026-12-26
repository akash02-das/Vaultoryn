import type { LucideIcon } from "lucide-react";

export function EmptyState(props: {
  icon: LucideIcon;
  message: string;
  children?: React.ReactNode;
}) {
  const Icon = props.icon;
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-accent text-primary">
        <Icon aria-hidden className="size-6" />
      </span>
      <p className="max-w-sm text-sm text-muted-foreground">{props.message}</p>
      {props.children}
    </div>
  );
}
