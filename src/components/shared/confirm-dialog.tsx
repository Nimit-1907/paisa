"use client";

import * as React from "react";

import { useBackLayer } from "@/hooks/use-back-layer";
import { HoldButton } from "@/components/shared/hold-button";
import { ProgressButton } from "@/components/shared/progress-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";

/**
 * Confirmation for something that cannot be undone.
 *
 * A dialog on every size, not a bottom sheet: a destructive question should
 * not look like the sheets people dismiss by swiping all day.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  tone = "destructive",
  pending = false,
  hold = false,
  working,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /**
   * Red only for what removes something. Archiving hides an account and can
   * be reversed; a red button would claim otherwise.
   */
  tone?: "destructive" | "default";
  pending?: boolean;
  /**
   * Held rather than tapped, for deleting something with a history: an
   * account, a group, an investment, a goal.
   */
  hold?: boolean;
  /** For something slow: the button fills as it goes and says this. */
  working?: string;
  /**
   * Omit to show an explanation with a single button: "you cannot do that,
   * and here is why". Better than a disabled menu item, which says no and
   * says nothing else.
   */
  onConfirm?: () => void;
}) {
  useBackLayer(open, () => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex-row gap-2.5">
          <Button
            variant="outline"
            size="main"
            className="flex-1"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            {cancelLabel}
          </Button>
          {onConfirm && hold ? (
            <HoldButton
              label={confirmLabel}
              className="flex-1"
              disabled={pending}
              onConfirm={onConfirm}
            >
              {pending ? <Spinner /> : null}
            </HoldButton>
          ) : onConfirm && working ? (
            <ProgressButton
              size="main"
              className="flex-1"
              state={pending ? "working" : "idle"}
              label={confirmLabel}
              working={working}
              done={confirmLabel}
              onClick={onConfirm}
            />
          ) : onConfirm ? (
            <Button
              variant={tone === "destructive" ? "destructive" : "default"}
              size="main"
              className="flex-1"
              onClick={onConfirm}
              disabled={pending}
            >
              {pending ? <Spinner /> : null}
              {confirmLabel}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
