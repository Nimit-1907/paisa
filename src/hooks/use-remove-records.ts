"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import {
  deleteTransactions,
  restoreTransactions,
} from "@/actions/transactions";
import { willLeave, willReturn } from "@/lib/leaving";
import { toast } from "@/lib/toast";

/**
 * Deletes records, one or many, with one Undo, the same from every screen.
 *
 * The server hands the rows back whole (payee and tags included), and Undo
 * sends exactly that back. A screen that shows the records passes `onGone`,
 * to take them off before the server has answered, and `onBack`, to put them
 * back when it refuses or somebody undoes it. `onDone` follows each answer.
 */
export function useRemoveRecords<T extends { id: string }>({
  onGone,
  onBack,
  onDone,
}: {
  onGone?: (records: T[]) => void;
  onBack?: (records: T[]) => void;
  onDone?: () => void;
} = {}) {
  const router = useRouter();
  const screen = React.useRef({ onGone, onBack, onDone });
  screen.current = { onGone, onBack, onDone };

  return React.useCallback(
    (records: T[]) => {
      if (records.length === 0) return;
      const ids = records.map((record) => record.id);
      const putBack = () => {
        willReturn(ids);
        screen.current.onBack?.(records);
        router.refresh();
      };

      willLeave(ids);
      screen.current.onGone?.(records);

      void (async () => {
        let result;
        try {
          result = await deleteTransactions({ ids });
        } catch (thrown) {
          console.error("[records]", thrown);
          toast.error("Could not delete that. Check your connection.");
          putBack();
          return;
        }
        if (!result.ok) {
          toast.error(result.error);
          putBack();
          return;
        }

        router.refresh();
        screen.current.onDone?.();
        const { deleted, undo } = result.data;
        toast.success(
          deleted === 1 ? "Record deleted" : `${deleted} records deleted`,
          {
            action: {
              label: "Undo",
              onClick: () => {
                willReturn(ids);
                screen.current.onBack?.(records);
                void restoreTransactions({ undo })
                  .then((undone) => {
                    if (!undone.ok) toast.error(undone.error);
                  })
                  .catch((thrown: unknown) => {
                    console.error("[records]", thrown);
                    toast.error("Could not undo that. Check your connection.");
                  })
                  .finally(() => {
                    router.refresh();
                    screen.current.onDone?.();
                  });
              },
            },
          },
        );
      })();
    },
    [router],
  );
}
