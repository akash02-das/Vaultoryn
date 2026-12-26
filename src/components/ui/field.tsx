import { useId } from "react";
import { Input as BaseInput } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

export type FieldProps = { label: string; error?: string; hint?: string };

export function FieldNote({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (!error && !hint) return null;
  return (
    <p id={id} className={`text-xs ${error ? "text-expense" : "text-muted-foreground"}`}>
      {error ?? hint}
    </p>
  );
}

const describe = (id: string, { error, hint }: { error?: string; hint?: string }) => ({
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error || hint ? `${id}-note` : undefined,
});

export function Input({
  label,
  error,
  hint,
  className,
  ...props
}: FieldProps & React.ComponentProps<"input">) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <BaseInput
        id={id}
        className={`h-10 rounded-control bg-card ${className ?? ""}`}
        {...describe(id, { error, hint })}
        {...props}
      />
      <FieldNote id={`${id}-note`} error={error} hint={hint} />
    </div>
  );
}

export function Select({
  label,
  error,
  hint,
  children,
  ...props
}: FieldProps & Omit<React.ComponentProps<"select">, "size">) {
  const id = useId();
  return (
    <div className="space-y-1.5 *:data-[slot=native-select-wrapper]:w-full">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {/* The browser's own list: the best picker on a phone, and fully accessible. */}
      <NativeSelect
        id={id}
        className="h-10 rounded-control bg-card"
        {...describe(id, { error, hint })}
        {...props}
      >
        {children}
      </NativeSelect>
      <FieldNote id={`${id}-note`} error={error} hint={hint} />
    </div>
  );
}
