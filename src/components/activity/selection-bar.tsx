"use client";

import * as React from "react";

import { ArrowLeftRight, Trash2, X } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import { Button } from "@/components/ui/button";
import type { TransactionRow } from "@/lib/queries/transactions";

/**
 * What to do with the records picked, in the place of the dock.
 *
 * On the toast's own surface: both float over the list and say what the last
 * tap came to.
 */
export function SelectionBar({
  picked,
  all,
  onAll,
  onMove,
  onDelete,
  onClose,
}: {
  picked: TransactionRow[];
  /** Everything that can be picked already is. */
  all: boolean;
  onAll: () => void;
  onMove: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  // The dock steps aside for as long as this is up.
  React.useEffect(() => {
    document.documentElement.dataset.picking = "";
    return () => {
      delete document.documentElement.dataset.picking;
    };
  }, []);

  const none = picked.length === 0;
  const spent = picked.reduce(
    (sum, row) => (row.type === "expense" ? sum + BigInt(row.amount) : sum),
    0n,
  );

  return (
    <div
      role="toolbar"
      aria-label="Selected records"
      className="bg-toast border-toast-line rounded-dialog shadow-toast fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex items-center gap-0.5 border p-2 lg:right-6 lg:bottom-6 lg:left-auto lg:w-[400px]"
    >
      <Button
        variant="ghost"
        size="icon-touch"
        aria-label="Stop selecting"
        onClick={onClose}
      >
        <X className="size-5" aria-hidden="true" />
      </Button>
      <p className="min-w-0 flex-1 leading-tight" aria-live="polite">
        <span className="block truncate font-semibold">
          {none ? "Tap records" : `${picked.length} selected`}
        </span>
        <span className="text-text-secondary block truncate text-sm">
          {none ? (
            "to choose them"
          ) : spent > 0n ? (
            <>
              <Amount value={spent} signDisplay="never" whole /> spent
            </>
          ) : (
            "Nothing spent"
          )}
        </span>
      </p>
      <Button
        variant="ghost"
        size="touch"
        className="text-toast-action px-2.5"
        onClick={onAll}
      >
        {all ? "None" : "All"}
      </Button>
      <Button
        variant="ghost"
        size="icon-touch"
        aria-label="Move to another account"
        disabled={none}
        onClick={onMove}
      >
        <ArrowLeftRight className="size-5" aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-touch"
        aria-label="Delete selected"
        className="text-expense"
        disabled={none}
        onClick={onDelete}
      >
        <Trash2 className="size-5" aria-hidden="true" />
      </Button>
    </div>
  );
}
