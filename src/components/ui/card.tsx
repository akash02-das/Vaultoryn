export function Card({ className = "", ...props }: React.ComponentProps<"div">) {
  return (
    <div className={`rounded-card border border-border bg-surface p-6 ${className}`} {...props} />
  );
}
