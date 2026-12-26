"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Holds a form's controls until the page has finished starting. A server-rendered form can be
 * seen before that, and anything chosen or typed in it then would be silently reset.
 */
export function ReadyFieldset({ className = "", ...props }: React.ComponentProps<"fieldset">) {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return <fieldset className={`min-w-0 ${className}`} disabled={!ready} {...props} />;
}
