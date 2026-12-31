"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { toast } from "@/lib/toast";

import { markFirstRecordSeen } from "@/actions/profile";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "@/actions/transactions";
import {
  useCurrency,
  useFormatMoney,
  useHaptic,
} from "@/components/profile-provider";
import { useRemoveRecords } from "@/hooks/use-remove-records";
import { parseAmount } from "@/lib/amount";
import { EMPTY_SHEET_DATA, type SheetData } from "@/lib/sheet-data";
import type {
  RecordDraft,
  RecordSubmit,
} from "@/components/records/record-sheet";
import type { TransactionType } from "@/lib/schemas/transactions";
import { lazySheet } from "@/components/shared/lazy-sheet";

const RecordSheet = lazySheet(() =>
  import("@/components/records/record-sheet").then((file) => file.RecordSheet),
);

type RecordSheetContextValue = {
  /** Opens a blank sheet, optionally on the Income or Transfer tab. */
  openAdd: (type?: TransactionType) => void;
  openEdit: (draft: RecordDraft) => void;
  /**
   * Opens Add Record with what is already known filled in: a typed line, a
   * shared message. The draft has no `mode`, so Save creates a new record.
   */
  openFilled: (draft: Omit<RecordDraft, "mode">) => void;
  /**
   * Whether an entry is on screen, asked when it matters. What opens the
   * sheet by itself asks first: a second draft would not replace the first.
   */
  isOpen: () => boolean;
  /**
   * Lets the screen showing the records take over saving, so the row can
   * appear before the server answers. Returns the undo function.
   */
  setSubmitHandler: (handler: RecordSubmit | null) => () => void;
  setDeleteHandler: (handler: ((id: string) => void) | null) => () => void;
  /**
   * Lets the screen drop a row quietly once the receipt toast's Undo has
   * deleted it. Without it the list kept the row: a refresh merges new rows
   * in, it never takes rows out.
   */
  setForgetHandler: (handler: ((id: string) => void) | null) => () => void;
  /**
   * The record saved a moment ago, so the list can point at it.
   *
   * Clears itself after a second and a half: it marks "this one is new", not
   * "this one is selected".
   */
  lastSavedId: string | null;
  /** False when there is no account to book a record to. */
  ready: boolean;
  /** The pickers' data once it has loaded, for quick entry. */
  sheetData: SheetData | null;
  /**
   * Saves a new record without opening the sheet, through the same path as
   * Save: the screen's optimistic row, the receipt toast and its Undo.
   */
  save: RecordSubmit;
};

const RecordSheetContext = React.createContext<RecordSheetContextValue>({
  openAdd: () => {},
  openEdit: () => {},
  openFilled: () => {},
  isOpen: () => false,
  setSubmitHandler: () => () => {},
  setDeleteHandler: () => () => {},
  setForgetHandler: () => () => {},
  lastSavedId: null,
  ready: false,
  sheetData: null,
  save: async () => ({ ok: false, error: "Not ready yet." }),
});

/** Longer than the sheet takes to slide away. */
const SHUT_MS = 1000;

/**
 * Holds the one Add Record sheet the whole app shares.
 *
 * The FAB is in the (app) layout and has to work from every tab, so the sheet
 * lives here rather than in any one screen. The Records screen takes over
 * submitting while it is mounted, that is what lets a new row appear
 * optimistically instead of waiting for a round trip.
 */
export function RecordSheetProvider({
  data,
  timeZone,
  firstRecordSeen,
  children,
}: {
  /**
   * Streamed rather than awaited by the layout, so no page waits for the
   * pickers of a sheet that is not open. Read with use() below, inside a
   * Suspense boundary of its own.
   */
  data: Promise<SheetData>;
  timeZone: string;
  /** False until the "first record" note has been shown once. */
  firstRecordSeen: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const formatMoney = useFormatMoney();
  const tap = useHaptic();
  const [open, setOpen] = React.useState(false);
  const openNow = React.useRef(open);
  openNow.current = open;
  // The resolved sheet data, lifted out of the Suspense boundary below for
  // the two things outside it that need it: whether Add is ready, and the
  // category name in the saved toast.
  const [loaded, setLoaded] = React.useState<SheetData | null>(null);
  const accounts = loaded?.accounts ?? EMPTY_SHEET_DATA.accounts;
  const categories = loaded?.categories ?? EMPTY_SHEET_DATA.categories;
  const [lastSavedId, setLastSavedId] = React.useState<string | null>(null);
  // Within this page's lifetime the profile prop is stale the moment the
  // first record is saved, so the ref stops a second celebration.
  const celebrated = React.useRef(false);
  const [draft, setDraft] = React.useState<RecordDraft | null>(null);
  /** Which tab a sheet opened from the palette or Transfer starts on. */
  const [addType, setAddType] = React.useState<TransactionType>("expense");
  const handlerRef = React.useRef<RecordSubmit | null>(null);
  const deleteRef = React.useRef<((id: string) => void) | null>(null);
  const forgetRef = React.useRef<((id: string) => void) | null>(null);
  // `submit` is declared below the context value; the value reaches it
  // through this, so it does not have to be rebuilt on every save.
  const submitRef = React.useRef<RecordSubmit | null>(null);

  const defaultSubmit = React.useCallback<RecordSubmit>(
    async (values, context) => {
      const result = context.editingId
        ? await updateTransaction({ ...values, id: context.editingId })
        : await createTransaction(values);

      if (result.ok) router.refresh();
      return result;
    },
    [router],
  );

  const value = React.useMemo<RecordSheetContextValue>(
    () => ({
      openAdd: (type) => {
        setDraft(null);
        setAddType(type ?? "expense");
        setOpen(true);
      },
      openEdit: (next) => {
        setDraft({ ...next, mode: "edit" });
        setOpen(true);
      },
      openFilled: (next) => {
        setDraft(next);
        setOpen(true);
      },
      isOpen: () => openNow.current,
      setSubmitHandler: (handler) => {
        handlerRef.current = handler;
        return () => {
          if (handlerRef.current === handler) handlerRef.current = null;
        };
      },
      setDeleteHandler: (handler) => {
        deleteRef.current = handler;
        return () => {
          if (deleteRef.current === handler) deleteRef.current = null;
        };
      },
      setForgetHandler: (handler) => {
        forgetRef.current = handler;
        return () => {
          if (forgetRef.current === handler) forgetRef.current = null;
        };
      },
      lastSavedId,
      // Ready while the pickers are still loading: a tap in those few
      // milliseconds opens the sheet, which appears as soon as they land.
      // Not ready only once it is known there is no account to book to.
      ready: loaded === null || accounts.length > 0,
      sheetData: loaded,
      save: (values, context) =>
        submitRef.current
          ? submitRef.current(values, context)
          : Promise.resolve({ ok: false, error: "Not ready yet." }),
    }),
    [loaded, accounts.length, lastSavedId],
  );

  /** Takes back a record that was just saved. True when it is gone. */
  const undoSaved = React.useCallback(
    async (id: string) => {
      try {
        const undone = await deleteTransaction({ id });
        if (!undone.ok) {
          toast.error(undone.error);
          return false;
        }
        forgetRef.current?.(id);
        return true;
      } catch (thrown) {
        console.error("[records]", thrown);
        toast.error("Could not undo that. Check your connection.");
        return false;
      } finally {
        router.refresh();
      }
    },
    [router],
  );

  /**
   * Every save ends the same way, wherever the sheet was opened from.
   *
   * This is the ending people repeat most, so it says what was saved rather
   * than that something was: "Saved ₹450 to Food", the same words the Save
   * button had. Undo deletes the
   * record it just made, with no second toast, the row leaving the list is
   * the confirmation.
   */
  const submit = React.useCallback<RecordSubmit>(
    async (values, context) => {
      const result = await (handlerRef.current ?? defaultSubmit)(
        values,
        context,
      );

      if (!result.ok) return result;

      tap();

      if (context.editingId) {
        setLastSavedId(context.editingId);
        return result;
      }

      const saved = result.data.id;
      setLastSavedId(saved);
      const alert = result.data.budgetAlert ?? null;

      const sum = parseAmount(values.amount || "0", currency.decimals);
      const category = categories.find(
        (option) => option.id === values.categoryId,
      );

      const amount = sum.ok
        ? formatMoney(sum.minor, { signDisplay: "never", paise: "trim" })
        : "";
      const said =
        values.type === "transfer"
          ? `Moved ${amount} to ${accounts.find((option) => option.id === values.toAccountId)?.name ?? "the other account"}`
          : `Saved ${amount} ${values.type === "income" ? "from" : "to"} ${category?.name ?? "your records"}`;

      // The first record is the moment this app either becomes a habit or
      // does not. It gets the sentence; every one after it gets the receipt.
      const first = !firstRecordSeen && !celebrated.current;

      if (first) {
        celebrated.current = true;

        // Nothing user-facing hangs on this: the worst a failure costs is
        // the same friendly line a second time. It is still logged rather
        // than dropped, because a rejection nobody handles is how a broken
        // action stays broken.
        markFirstRecordSeen()
          .then((noted) => {
            if (!noted.ok) console.error("[records]", noted.error);
          })
          .catch((thrown: unknown) => console.error("[records]", thrown));
      }

      const undo = { label: "Undo", onClick: () => void undoSaved(saved) };

      // Save & new says it itself, beside the amount, with its Undo. A
      // toast as well only for what that line does not say.
      if (context.another && !first) {
        // Short, so it does not reach down over the next amount. Its own id:
        // under "record-saved" it would take on the Undo of a save before it.
        if (alert) toast.warning(alert, { id: "budget-alert" });
        return result;
      }

      toast.success(first ? "Your first record is in. Nice start." : said, {
        /*
         * One toast, replaced each time.
         *
         * "Save & new" leaves the sheet open for the next receipt, so a
         * run of five would otherwise stack five toasts, each with its own
         * Undo pointing at a different record. One that updates in place
         * says the same thing more calmly, and its Undo always means the
         * last thing saved.
         */
        id: "record-saved",
        // When this save took its category past 80% or 100% of its
        // budget, that is said too.
        description: alert ?? undefined,
        // After Save & new the sheet has the Undo: two could each delete the
        // same record, and only its own puts the entry back.
        action: context.another ? undefined : undo,
      });

      return result;
    },
    [
      defaultSubmit,
      accounts,
      categories,
      currency.decimals,
      firstRecordSeen,
      formatMoney,
      tap,
      undoSaved,
    ],
  );

  submitRef.current = submit;

  /** Back to a kept entry, and to what it was editing when it was left. */
  const resume = React.useCallback((kept: RecordDraft | null) => {
    setDraft(kept);
    setOpen(true);
  }, []);

  // A shared receipt's picture is let go of with its entry, once the sheet is
  // out of sight. One kept for Resume holds its own.
  const heldPicture = draft?.receipt !== undefined;
  React.useEffect(() => {
    if (open || !heldPicture) return;
    const timer = window.setTimeout(() => setDraft(null), SHUT_MS);
    return () => window.clearTimeout(timer);
  }, [open, heldPicture]);

  // A sheet opened while the pickers loaded, which then came back with no
  // account to book to: close it rather than leave an empty form open.
  React.useEffect(() => {
    if (!loaded || loaded.accounts.length > 0) return;
    setOpen(false);

    // Said rather than only disabled: a dead Add button explains nothing.
    // Refreshing re-runs the layout, which hands over a new promise.
    if (loaded.failed) {
      toast.error("Could not load your accounts.", {
        id: "sheet-data-failed",
        description: "Adding a record needs them.",
        action: { label: "Retry", onClick: () => router.refresh() },
      });
    }
  }, [loaded, router]);

  // Long enough to notice the new row, short enough not to read as a state.
  React.useEffect(() => {
    if (!lastSavedId) return;

    const timer = window.setTimeout(() => setLastSavedId(null), 1500);
    return () => window.clearTimeout(timer);
  }, [lastSavedId]);

  const removeHere = useRemoveRecords();
  const remove = React.useCallback(
    (id: string) => {
      tap();

      // The Records screen registers its own, which can show the row
      // disappearing; elsewhere the page is refreshed, with the same Undo.
      if (deleteRef.current) {
        deleteRef.current(id);
        return;
      }

      removeHere([{ id }]);
    },
    [removeHere, tap],
  );

  return (
    <RecordSheetContext.Provider value={value}>
      {children}

      {/*
        Its own boundary, with nothing as the fallback: the sheet is closed
        until somebody taps Add, which stays disabled until this resolves.
      */}
      <React.Suspense fallback={null}>
        <LoadedSheet
          data={data}
          onLoaded={setLoaded}
          open={open}
          onOpenChange={setOpen}
          draft={draft}
          defaultType={addType}
          onSubmit={submit}
          onDelete={remove}
          onUndo={undoSaved}
          onResume={resume}
          timeZone={timeZone}
        />
      </React.Suspense>
    </RecordSheetContext.Provider>
  );
}

/** The sheet, once the layout's promise of its pickers has resolved. */
function LoadedSheet({
  data,
  onLoaded,
  ...sheet
}: {
  data: Promise<SheetData>;
  onLoaded: (data: SheetData) => void;
} & Omit<React.ComponentProps<typeof RecordSheet>, keyof SheetData>) {
  const resolved = React.use(data);

  React.useEffect(() => {
    onLoaded(resolved);
  }, [resolved, onLoaded]);

  return <RecordSheet {...sheet} {...resolved} />;
}

export function useRecordSheet() {
  return React.useContext(RecordSheetContext);
}
