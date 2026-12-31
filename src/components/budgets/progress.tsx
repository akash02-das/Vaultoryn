import type { Budget } from "@/lib/api/hooks";

const FILL = { ok: "bg-primary", near: "bg-warning", over: "bg-expense", reached: "bg-income" };

/** The words carry the state; the colour only repeats them. */
export const STATUS_LABEL = { ok: "On track", near: "Near the limit", over: "Over budget" };

export function Progress(props: {
  label: string;
  percent: number;
  status: Budget["status"] | "reached";
  /** What the percentage is of, read out to screen readers. */
  verb?: string;
}) {
  const width = Math.min(props.percent, 100);
  return (
    <div
      role="progressbar"
      aria-label={props.label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={width}
      aria-valuetext={`${props.percent}% ${props.verb ?? "used"}`}
      className="h-2 overflow-hidden rounded-full bg-muted"
    >
      <div
        className={`h-full rounded-full transition-all ${FILL[props.status ?? "ok"]}`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}
