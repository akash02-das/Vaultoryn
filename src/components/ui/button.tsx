import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-control text-sm font-medium whitespace-nowrap transition-all duration-150 select-none active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground shadow-sm hover:brightness-110",
        secondary: "border border-border bg-card shadow-xs hover:bg-accent",
        outline: "border border-border bg-card shadow-xs hover:bg-accent",
        ghost: "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        destructive: "border border-border bg-card text-destructive hover:bg-destructive/10",
        default: "bg-primary text-primary-foreground shadow-sm hover:brightness-110",
      },
      size: { default: "h-10 px-4", sm: "h-9 px-3", lg: "h-11 px-5", icon: "size-10" },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

type Variants = VariantProps<typeof buttonVariants>;

export const buttonClass = (variant: Variants["variant"] = "primary", className = "") =>
  cn(buttonVariants({ variant }), className);

export function Button({
  variant,
  size,
  className,
  type = "button",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & Variants & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : "button";
  return (
    <Component
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
