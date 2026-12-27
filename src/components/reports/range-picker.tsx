"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";

export type Preset = { label: string; from: string; to: string };

export function RangePicker(props: { presets: Preset[]; from: string; to: string; today: string }) {
  const router = useRouter();
  const [from, setFrom] = useState(props.from);
  const [to, setTo] = useState(props.to);
  const chosen = props.presets.find((p) => p.from === props.from && p.to === props.to);

  return (
    <Card className="space-y-4">
      <nav aria-label="Date range">
        <ul className="flex flex-wrap gap-2">
          {props.presets.map((preset) => (
            <li key={preset.label}>
              <Link
                href={`/reports?from=${preset.from}&to=${preset.to}`}
                aria-current={preset === chosen ? "true" : undefined}
                className={buttonClass(
                  "secondary",
                  "aria-[current]:border-primary aria-[current]:text-primary",
                )}
              >
                {preset.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <ReadyFieldset className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <DatePicker label="From" max={props.today} value={from} onChange={setFrom} />
        <DatePicker
          label="To"
          max={props.today}
          value={to}
          error={from > to ? "The end date is before the start date" : undefined}
          onChange={setTo}
        />
        <Button
          variant="secondary"
          disabled={from > to}
          onClick={() => router.push(`/reports?from=${from}&to=${to}`)}
        >
          Show
        </Button>
      </ReadyFieldset>
    </Card>
  );
}
