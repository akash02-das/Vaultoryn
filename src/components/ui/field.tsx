import { useId } from "react";
import { useController, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { ComboboxControl } from "@/components/ui/combobox";
import { Input as BaseInput } from "@/components/ui/input";
import type { Option } from "@/components/ui/options";
import { SelectControl } from "@/components/ui/select";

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

type ChoiceProps = FieldProps & {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
};

function Labelled({
  label,
  error,
  hint,
  children,
}: FieldProps & {
  children: (props: ReturnType<typeof describe> & { id: string }) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children({ id, ...describe(id, { error, hint }) })}
      <FieldNote id={`${id}-note`} error={error} hint={hint} />
    </div>
  );
}

/** A dropdown for a handful of choices. */
export function Select({ label, error, hint, ...props }: ChoiceProps) {
  return (
    <Labelled label={label} error={error} hint={hint}>
      {(field) => <SelectControl {...field} {...props} />}
    </Labelled>
  );
}

/** A dropdown with a search box, for accounts, categories, currencies and other long lists. */
export function Combobox({ label, error, hint, ...props }: ChoiceProps) {
  return (
    <Labelled label={label} error={error} hint={hint}>
      {(field) => <ComboboxControl {...field} searchLabel={`Search: ${label}`} {...props} />}
    </Labelled>
  );
}

type Bound<T extends FieldValues> = Omit<ChoiceProps, "value" | "onChange" | "error" | "ref"> & {
  control: Control<T>;
  name: FieldPath<T>;
  /** Runs after the form has the new value. */
  onChange?: (value: string) => void;
};

/** `Select` or `Combobox` wired to a React Hook Form field, with its error. */
function useChoice<T extends FieldValues>({ control, name, onChange, ...props }: Bound<T>) {
  const { field, fieldState } = useController({ control, name });
  return {
    ...props,
    ref: field.ref,
    value: String(field.value ?? ""),
    error: fieldState.error?.message,
    onChange: (value: string) => {
      field.onChange(value);
      onChange?.(value);
    },
  };
}

export function FormSelect<T extends FieldValues>(props: Bound<T>) {
  return <Select {...useChoice(props)} />;
}

export function FormCombobox<T extends FieldValues>(props: Bound<T>) {
  return <Combobox {...useChoice(props)} />;
}
