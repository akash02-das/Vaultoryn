"use client";

import { useRecurringRun } from "@/lib/api/hooks";

/** Draws nothing. Being in the signed-in layout, it runs whichever page is opened first. */
export function RecurringRunner() {
  useRecurringRun();
  return null;
}
