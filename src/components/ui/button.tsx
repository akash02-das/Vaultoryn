const variants = {
  primary: "bg-primary text-primary-foreground hover:opacity-90",
  secondary: "border border-border bg-surface hover:bg-background",
  ghost: "text-muted hover:text-foreground",
};

type Props = React.ComponentProps<"button"> & { variant?: keyof typeof variants };

export function Button({ variant = "primary", className = "", type = "button", ...props }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex h-10 shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-control px-4 text-sm font-medium transition disabled:opacity-60 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
