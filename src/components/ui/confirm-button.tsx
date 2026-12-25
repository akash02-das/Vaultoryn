"use client";

import { useRef } from "react";
import { Button } from "./button";

/** A button that asks before acting. The native dialog handles focus and the Escape key. */
export function ConfirmButton(props: {
  label: string;
  title: string;
  message: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        variant="secondary"
        disabled={props.disabled}
        onClick={() => dialog.current?.showModal()}
      >
        {props.label}
      </Button>
      <dialog
        ref={dialog}
        aria-label={props.title}
        className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-card border border-border bg-surface p-6 text-foreground backdrop:bg-black/50"
      >
        <h2 className="font-display text-lg font-semibold">{props.title}</h2>
        <p className="mt-2 text-sm text-muted">{props.message}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              dialog.current?.close();
              props.onConfirm();
            }}
          >
            {props.label}
          </Button>
        </div>
      </dialog>
    </>
  );
}
