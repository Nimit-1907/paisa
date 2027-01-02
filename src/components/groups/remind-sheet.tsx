"use client";

import * as React from "react";

import { Copy, MessageSquare, Share } from "@/components/icons";
import { useLast } from "@/components/groups/use-last";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { toast } from "@/lib/toast";

export type Reminder = { name: string; message: string };

/**
 * A message to somebody about money, to read and change before it goes.
 * Paisa sends nothing and knows no phone number: it is handed to WhatsApp,
 * or to whatever the phone shares with.
 */
export function RemindSheet({
  open,
  reminder,
  onOpenChange,
}: {
  open: boolean;
  reminder: Reminder | null;
  onOpenChange: (open: boolean) => void;
}) {
  const shown = useLast(reminder);
  const [text, setText] = React.useState("");
  const [canShare, setCanShare] = React.useState(false);

  React.useEffect(() => {
    setCanShare(typeof navigator.share === "function");
  }, []);
  React.useEffect(() => {
    if (reminder) setText(reminder.message);
  }, [reminder]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Message copied");
      onOpenChange(false);
    } catch {
      toast.error("Could not copy. Select the message and copy it instead.");
    }
  }

  async function share() {
    try {
      await navigator.share({ text });
      onOpenChange(false);
    } catch (thrown) {
      // Closing the share sheet is not a failure.
      if (thrown instanceof DOMException && thrown.name === "AbortError")
        return;
      void copy();
    }
  }

  const empty = text.trim() === "";

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Remind ${shown?.name ?? ""}`}
      description="You send it, so change it as you like"
    >
      <SheetBody>
        <FormRow id="remind-text" label="Message" required>
          {(props) => (
            <textarea
              {...props}
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={4}
              maxLength={500}
              className="bg-surface rounded-control focus-visible:border-accent block min-h-28 w-full resize-y border px-3 py-3 text-base"
            />
          )}
        </FormRow>
      </SheetBody>
      <SheetFooter>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          disabled={empty}
          onClick={() => void (canShare ? share() : copy())}
        >
          {canShare ? (
            <Share className="size-4" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          {canShare ? "Share" : "Copy"}
        </Button>
        <Button
          size="main"
          className="flex-1"
          disabled={empty}
          onClick={() => {
            window.open(
              `https://wa.me/?text=${encodeURIComponent(text)}`,
              "_blank",
              "noopener,noreferrer",
            );
            onOpenChange(false);
          }}
        >
          <MessageSquare className="size-4" aria-hidden="true" />
          WhatsApp
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
