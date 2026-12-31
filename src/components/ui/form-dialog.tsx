"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonClass } from "@/components/ui/button";

export type DialogRequest = {
  title: string;
  content: React.ReactNode;
};

type Inside = {
  /** Closes at once, after something was saved. */
  close: () => void;
  /** Closes, asking first if something typed would be lost. */
  cancel: () => void;
  setDirty: (dirty: boolean) => void;
};

const OpenDialog = createContext<((request: DialogRequest) => void) | null>(null);
const InsideDialog = createContext<Inside | null>(null);

export const useOpenDialog = () => useContext(OpenDialog)!;

/** Null on a page of its own, so a form can tell where it is. */
export const useDialog = () => useContext(InsideDialog);

/** Tells the surrounding dialog that closing would lose something. */
export function useUnsavedChanges(dirty: boolean) {
  const setDirty = useDialog()?.setDirty;
  useEffect(() => {
    setDirty?.(dirty);
    return () => setDirty?.(false);
  }, [dirty, setDirty]);
}

/**
 * The one dialog of the signed-in screens. It lives in the layout, so it survives the list
 * behind it being redrawn when something is saved.
 */
export function DialogHost({ children }: { children: React.ReactNode }) {
  // What was asked for stays while the dialog animates out. Each opening gets a new number,
  // so one still leaving cannot act on the click that opened the next.
  const [shown, setShown] = useState<{ request: DialogRequest; number: number; open: boolean }>();
  const [asking, setAsking] = useState(false);
  const dirty = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const open = useCallback((next: DialogRequest) => {
    opener.current = document.activeElement as HTMLElement | null;
    dirty.current = false;
    setShown((last) => ({ request: next, number: (last?.number ?? 0) + 1, open: true }));
  }, []);
  const hide = useCallback(() => setShown((last) => last && { ...last, open: false }), []);
  const close = useCallback(() => {
    dirty.current = false;
    setAsking(false);
    hide();
  }, [hide]);
  const cancel = useCallback(() => (dirty.current ? setAsking(true) : close()), [close]);
  const setDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);

  // Following a link leaves the dialog's subject behind.
  const [seen, setSeen] = useState(pathname);
  if (seen !== pathname) {
    setSeen(pathname);
    hide();
    setAsking(false);
  }

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => dirty.current && event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return (
    <OpenDialog.Provider value={open}>
      {children}
      <Dialog.Root
        key={shown?.number}
        open={!!shown?.open}
        onOpenChange={(next) => !next && cancel()}
      >
        <Dialog.Portal>
          <Dialog.Overlay
            className="fixed inset-0 z-40 bg-black/50 duration-200 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
            onClick={cancel}
          />
          <Dialog.Content
            aria-describedby={undefined}
            // Only the backdrop closes it. Radix judges "outside" when the click ends, by which
            // time that click may have closed a question or opened this very dialog.
            onInteractOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => {
              // The first field, rather than the close button.
              const first = body.current?.querySelector<HTMLElement>(
                "input:not([type=hidden]):not(:disabled), button[role=combobox]:not(:disabled)",
              );
              if (!first) return;
              event.preventDefault();
              first.focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              opener.current?.focus();
            }}
            className="fixed inset-x-0 bottom-0 z-40 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-card border border-border bg-card shadow-xl duration-200 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-card sm:data-[state=closed]:fade-out-0 sm:data-[state=closed]:zoom-out-95 sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=open]:fade-in-0 sm:data-[state=open]:zoom-in-95 sm:data-[state=open]:slide-in-from-bottom-0"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border py-3 pr-3 pl-5">
              <Dialog.Title className="min-w-0 font-display text-lg font-semibold break-words">
                {shown?.request.title}
              </Dialog.Title>
              <Button variant="ghost" className="size-10 px-0" onClick={cancel}>
                <X aria-hidden className="size-5" />
                <span className="sr-only">Close</span>
              </Button>
            </div>
            <div
              ref={body}
              // A form's own action bar reaches the bottom edge, so no space under it then.
              className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-4 pb-5 has-data-actions:pb-0"
            >
              <InsideDialog.Provider value={{ close, cancel, setDirty }}>
                {shown?.request.content}
              </InsideDialog.Provider>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Discard changes?</AlertDialogTitle>
            <AlertDialogDescription>What you have entered is not saved yet.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={close}>Discard</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </OpenDialog.Provider>
  );
}

/**
 * A real link that opens a dialog instead. The address still works on its own, in a new tab or
 * from a bookmark.
 */
export function DialogLink({
  dialog,
  onClick,
  ...props
}: React.ComponentProps<typeof Link> & { dialog: DialogRequest }) {
  const open = useOpenDialog();
  return (
    <Link
      {...props}
      aria-haspopup="dialog"
      onClick={(event) => {
        onClick?.(event);
        const elsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
        if (event.defaultPrevented || event.button !== 0 || elsewhere) return;
        event.preventDefault();
        open(dialog);
      }}
    />
  );
}

/** A button that opens a dialog, where there is no page of its own to link to. */
export function DialogButton({
  dialog,
  children,
}: {
  dialog: DialogRequest;
  children: React.ReactNode;
}) {
  const open = useOpenDialog();
  return (
    <Button variant="secondary" aria-haspopup="dialog" onClick={() => open(dialog)}>
      {children}
    </Button>
  );
}

/** Cancel and Save. In a dialog they stay in view while the fields scroll. */
export function FormActions(props: {
  submit: string;
  busy: boolean;
  /** Set once saved, while the next page loads. */
  done?: boolean;
  cancelHref: string;
}) {
  const dialog = useDialog();
  return (
    <div
      data-actions={dialog ? "" : undefined}
      className={
        dialog
          ? "sticky bottom-0 z-10 -mx-5 flex justify-end gap-2 border-t border-border bg-card px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          : "flex justify-end gap-2"
      }
    >
      {dialog ? (
        <Button variant="secondary" onClick={dialog.cancel}>
          Cancel
        </Button>
      ) : (
        <Link href={props.cancelHref} className={buttonClass("secondary")}>
          Cancel
        </Link>
      )}
      <Button type="submit" disabled={props.busy || props.done}>
        {props.busy ? "Saving…" : props.submit}
      </Button>
    </div>
  );
}
