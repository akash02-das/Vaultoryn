import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-card border border-border bg-card p-5 text-card-foreground shadow-(--shadow-card) sm:p-6",
        className,
      )}
      {...props}
    />
  );
}

/** A card with a heading, used for dashboard panels. */
export function Panel(props: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("min-w-0", props.className)}>
      <Card className="flex h-full flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold">{props.title}</h2>
            {props.description && (
              <p className="text-sm text-muted-foreground">{props.description}</p>
            )}
          </div>
          {props.action}
        </div>
        {props.children}
      </Card>
    </section>
  );
}
