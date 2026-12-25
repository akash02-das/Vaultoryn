import { useId } from "react";

const control =
  "h-10 w-full rounded-control border border-border bg-surface px-3 text-sm aria-invalid:border-expense";

type FieldProps = { label: string; error?: string; hint?: string };

export function Input({
  label,
  error,
  hint,
  ...props
}: FieldProps & React.ComponentProps<"input">) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        className={control}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        {...props}
      />
      {(error || hint) && (
        <p id={`${id}-note`} className={`text-xs ${error ? "text-expense" : "text-muted"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function Select({
  label,
  error,
  hint,
  children,
  ...props
}: FieldProps & React.ComponentProps<"select">) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        className={control}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        {...props}
      >
        {children}
      </select>
      {(error || hint) && (
        <p id={`${id}-note`} className={`text-xs ${error ? "text-expense" : "text-muted"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
