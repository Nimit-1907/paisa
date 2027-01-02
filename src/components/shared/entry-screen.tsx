"use client";

import * as React from "react";

import { TriangleAlert } from "@/components/icons";
import { FullScreenSheet } from "@/components/shared/full-screen-sheet";
import { useVioletBar } from "@/components/status-bar";
import { Card } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/*
 * The screen an amount is entered on: Add Record, and a group's bill.
 *
 *   <EntryScreen>
 *     <EntryMain>
 *       <EntryHead>   the violet: what it is, the amount, the line, the note
 *       <EntryBody>   what it is for, then an <EntryRow> of buttons
 *     <EntryKeys>     the keypad and <EntrySave>
 *
 * In the order it is told: how much, for what, from where and when. The
 * amount is the largest thing here and Save is under the thumb.
 *
 * Upright, both halves are `contents` and it is one column where only the
 * middle can scroll. On its side a phone is 360px tall, so there it splits:
 * what it is on the left, the keypad and Save on the right. Upright but too
 * short for all of it, the whole screen scrolls and Save stays at the
 * bottom.
 */

/** A ghost button on the violet: its own hover and focus colours. */
export const ON_HERO =
  "text-on-hero hover:text-on-hero hover:bg-black/15 focus-visible:outline-on-hero";

export function EntryScreen({
  open,
  onOpenChange,
  title,
  initialFocus,
  over,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  initialFocus?: React.RefObject<HTMLElement | null>;
  /** The sheets and dialogs it opens over itself. */
  over?: React.ReactNode;
  children: React.ReactNode;
}) {
  useVioletBar(open);
  return (
    <FullScreenSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      initialFocus={initialFocus}
      // The violet runs to the top edge, notch included.
      className="on-ground overflow-hidden pt-0 lg:py-0"
    >
      <div className="on-side:flex-row too-short:overflow-y-auto flex min-h-0 flex-1 flex-col">
        {children}
      </div>
      {over}
    </FullScreenSheet>
  );
}

export function EntryMain({ children }: { children: React.ReactNode }) {
  return (
    <div className="on-side:flex on-side:min-h-0 on-side:flex-1 on-side:flex-col on-side:overflow-y-auto contents">
      {children}
    </div>
  );
}

export function EntryHead({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-hero text-on-hero rounded-b-sheet relative z-10 shrink-0 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-center short:pb-1">
      {children}
    </div>
  );
}

export function EntryBody({ children }: { children: React.ReactNode }) {
  return (
    <div className="on-side:flex-none on-side:gap-2 on-side:overflow-visible too-short:flex-none too-short:gap-2 too-short:overflow-visible flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-4 py-2 short:gap-1 short:py-1">
      {children}
    </div>
  );
}

/** The card of two or three buttons, a hairline between each. */
export function EntryRow({ children }: { children: React.ReactNode }) {
  return (
    <Card className="[&>*+*]:before:bg-hairline flex shrink-0 [&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:inset-y-3 [&>*+*]:before:left-0 [&>*+*]:before:w-px">
      {children}
    </Card>
  );
}

export function EntryKeys({ children }: { children: React.ReactNode }) {
  return (
    <div className="on-side:flex on-side:min-h-0 on-side:w-[min(22rem,48%)] on-side:flex-col on-side:overflow-y-auto contents">
      {children}
    </div>
  );
}

/**
 * The one line under the amount: what this does, what is wrong with it, or
 * what was just saved. Always there, so nothing moves when it changes.
 */
export function EntryLine({
  id,
  text,
  tone,
  alert = false,
  undo,
}: {
  id: string;
  text: string;
  tone: "info" | "warning";
  /** Read out at once: it answers something just pressed. */
  alert?: boolean;
  /** What was just saved can be taken back. */
  undo?: { busy: boolean; onUndo: () => void };
}) {
  const warning = tone === "warning" && !undo;
  return (
    <div className="flex min-h-6 items-center justify-center gap-1 text-sm">
      <p
        id={id}
        role={alert ? "alert" : "status"}
        className={cn(
          "flex min-w-0 items-center gap-1",
          warning &&
            "bg-background text-expense rounded-control px-2 py-0.5 font-semibold",
        )}
      >
        {warning ? (
          <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
        ) : null}
        <span className="min-w-0">{text}</span>
      </p>
      {undo ? (
        <button
          type="button"
          aria-label={`Undo: ${text}`}
          disabled={undo.busy}
          onClick={undo.onUndo}
          className="focus-visible:outline-on-hero -my-3 h-11 shrink-0 px-2 font-semibold underline underline-offset-2"
        >
          Undo
        </button>
      ) : null}
    </div>
  );
}

/**
 * One line that grows, so a long note is still all there. It is text, so it
 * is the one field here that raises the device keyboard, and the keyboard's
 * Done puts it away again.
 */
export function EntryNote({
  value,
  onChange,
  inputRef,
  ...props
}: Omit<
  React.ComponentProps<"textarea">,
  "value" | "onChange" | "ref" | "rows" | "className" | "onKeyDown"
> & {
  value: string;
  onChange: (next: string) => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}) {
  // Measured rather than left to `field-sizing: content`, which iOS before
  // 26 does not have: there a long note would sit in a one-line box with
  // most of it out of sight.
  const own = React.useRef<HTMLTextAreaElement | null>(null);
  const node = inputRef ?? own;
  const fit = React.useCallback(
    (next: HTMLTextAreaElement | null) => {
      node.current = next;
      growToFit(next);
    },
    [node],
  );
  React.useLayoutEffect(() => growToFit(node.current), [value, node]);

  return (
    <textarea
      {...props}
      ref={fit}
      rows={1}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.shiftKey) return;
        event.preventDefault();
        event.currentTarget.blur();
      }}
      enterKeyHint="done"
      autoComplete="off"
      className="placeholder:text-on-hero/85 focus-visible:outline-on-hero rounded-control block focus-visible:-outline-offset-4 max-h-20 min-h-11 short:-mt-1 w-full resize-none bg-transparent px-3 py-2.5 text-center text-base"
    />
  );
}

/** Save, and beside it Save & new where there can be another. */
export function EntrySave({
  ready,
  saving,
  onSave,
  onSaveNew,
  children,
}: {
  ready: boolean;
  saving: boolean;
  onSave: () => void;
  onSaveNew?: () => void;
  /** What Save says: what it will do, or what is still missing. */
  children: React.ReactNode;
}) {
  return (
    <footer className="bg-background sticky bottom-0 z-10 flex shrink-0 gap-2 px-4 pt-1 pb-1">
      {onSaveNew ? (
        <Button
          variant="secondary"
          className={cn(
            "h-13.5 w-[4.25rem] shrink-0 px-0 text-sm leading-tight whitespace-normal",
            ready ? "bg-accent-soft text-accent" : "bg-surface",
          )}
          onClick={onSaveNew}
          disabled={saving}
          title="Save this and start another"
        >
          Save &amp;&nbsp;new
        </Button>
      ) : null}
      <Button
        className="bg-cta text-on-cta h-13.5 min-w-0 flex-1 text-base"
        onClick={onSave}
        disabled={saving}
      >
        {saving ? <Spinner /> : null}
        <span className="min-w-0 truncate">{children}</span>
      </Button>
    </footer>
  );
}

/** Sets a textarea to the height of its own text; `max-h` still caps it. */
function growToFit(node: HTMLTextAreaElement | null) {
  if (!node) return;
  node.style.height = "auto";
  node.style.height = `${node.scrollHeight}px`;
}
