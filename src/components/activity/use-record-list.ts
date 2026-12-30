"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import {
  createTransaction,
  loadMoreTransactions,
  moveTransactions,
  returnTransactions,
  updateTransaction,
} from "@/actions/transactions";
import { useCurrency } from "@/components/profile-provider";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import type {
  AccountOption,
  CategoryOption,
  RecordSubmit,
} from "@/components/records/record-sheet";
import { useRemoveRecords } from "@/hooks/use-remove-records";
import { willLeave } from "@/lib/leaving";
import type { TransactionRow } from "@/lib/queries/transactions";
import {
  belongs,
  byNewest,
  localDay,
  mergeRows,
  toOptimisticRow,
} from "@/lib/record-list";
import type { TransactionFilters } from "@/lib/schemas/transactions";
import { toast } from "@/lib/toast";

type Change =
  { kind: "put"; row: TransactionRow } | { kind: "drop"; id: string };

/**
 * The records on screen, and everything that changes them.
 *
 * Writes go through useOptimistic, so a new row is on screen before the
 * server has answered: on a phone, waiting a round trip per receipt is the
 * difference between logging the day's spending and not bothering.
 */
export function useRecordList({
  year,
  month,
  rows,
  hasMore,
  filters,
  from,
  to,
  timeZone,
  accounts,
  categories,
  onCreated,
}: {
  year: number;
  month: number;
  rows: TransactionRow[];
  hasMore: boolean;
  filters: TransactionFilters;
  /** The first and last local day of the list; empty for no end. */
  from: string;
  to: string;
  timeZone: string;
  accounts: AccountOption[];
  categories: CategoryOption[];
  onCreated: () => void;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const sheet = useRecordSheet();
  const [pending, startTransition] = React.useTransition();

  const [loaded, setLoaded] = React.useState(rows);
  const [more, setMore] = React.useState(hasMore);
  /** Ids deleted here, so a refresh that still carries them brings none back. */
  const [gone, setGone] = React.useState<ReadonlySet<string>>(new Set());
  /** Counts what this screen has changed, for a search to ask again. */
  const [changes, setChanges] = React.useState(0);
  const changed = React.useCallback(() => setChanges((n) => n + 1), []);

  // Two keys, because a refresh means two different things. Another month or
  // filter is another list: start again, in the same render, so no frame
  // shows the old rows under the new month. Everything else is the same list
  // with newer contents, and replacing it would lose the pages scrolled to.
  const scopeKey = `${year}-${month}-${JSON.stringify(filters)}`;
  const contentKey = React.useMemo(() => JSON.stringify(rows), [rows]);
  const [shownScope, setShownScope] = React.useState(scopeKey);
  const [shownContent, setShownContent] = React.useState(contentKey);
  if (shownScope !== scopeKey) {
    setShownScope(scopeKey);
    setShownContent(contentKey);
    setLoaded(rows.filter((row) => !gone.has(row.id)));
    setMore(hasMore);
  } else if (shownContent !== contentKey) {
    setShownContent(contentKey);
    setLoaded(mergeRows(rows, loaded, gone));
  }

  const [visible, applyOptimistic] = React.useOptimistic(
    loaded,
    (state: TransactionRow[], change: Change) => {
      const rest = state.filter(
        (row) => row.id !== (change.kind === "put" ? change.row.id : change.id),
      );
      return change.kind === "put"
        ? [change.row, ...rest].sort(byNewest)
        : rest;
    },
  );

  // For the handlers below, which are registered once and must not be made
  // again on every render.
  const now = React.useRef({
    visible,
    loaded,
    more,
    gone,
    scopeKey,
    window: { from, to, timeZone, filters },
    onCreated,
  });
  now.current = {
    visible,
    loaded,
    more,
    gone,
    scopeKey,
    window: { from, to, timeZone, filters },
    onCreated,
  };

  const submit = React.useCallback<RecordSubmit>(
    (values, context) =>
      new Promise((resolve) => {
        startTransition(async () => {
          try {
            // Inside the try: building the row touches crypto and the
            // calendar, and a throw out here would leave this promise
            // unsettled and the sheet stuck on "Saving".
            const { editingId } = context;
            const row = toOptimisticRow(values, {
              editing: editingId
                ? {
                    id: editingId,
                    row: now.current.visible.find(
                      (each) => each.id === editingId,
                    ),
                  }
                : null,
              accounts,
              categories,
              timeZone,
              decimals: currency.decimals,
            });

            // A record for another month, or one the filters leave out, is
            // not put in a list it does not belong to.
            const fits = row ? belongs(row, now.current.window) : null;
            const here = editingId
              ? now.current.visible.some((each) => each.id === editingId)
              : false;
            const show = fits === true || (fits === null && here);

            if (row && show) applyOptimistic({ kind: "put", row });
            else if (editingId && fits === false) {
              applyOptimistic({ kind: "drop", id: editingId });
            }

            const result = editingId
              ? await updateTransaction({ ...values, id: editingId })
              : await createTransaction(values);

            if (result.ok) {
              // Into `loaded` as well, under the id the server gave it: a
              // record on a later page is not in the refreshed first one,
              // and would snap back when the optimistic state settles.
              if (row && show) {
                setLoaded((current) =>
                  mergeRows(
                    [{ ...row, id: result.data.id }],
                    current,
                    now.current.gone,
                  ),
                );
              } else if (editingId && fits === false) {
                setLoaded((current) =>
                  current.filter((each) => each.id !== editingId),
                );
              }
              router.refresh();
              changed();
            }

            resolve(result);
            if (result.ok && !editingId) now.current.onCreated();
          } catch (thrown) {
            console.error("[records]", thrown);
            router.refresh();
            resolve({
              ok: false,
              error: "Could not save. Check your connection and try again.",
            });
          }
        });
      }),
    [
      accounts,
      categories,
      timeZone,
      currency.decimals,
      applyOptimistic,
      router,
      changed,
    ],
  );

  React.useEffect(() => sheet.setSubmitHandler(submit), [sheet, submit]);

  /** Rows taken off this list, so Undo puts back only what was on it. */
  const taken = React.useRef(new Map<string, TransactionRow>());

  const remove = useRemoveRecords<{ id: string }>({
    onGone: (records) => {
      const ids = new Set(records.map((record) => record.id));
      for (const row of now.current.loaded) {
        if (ids.has(row.id)) taken.current.set(row.id, row);
      }
      setGone((current) => new Set([...current, ...ids]));
      setLoaded((current) => current.filter((row) => !ids.has(row.id)));
    },
    onBack: (records) => {
      const ids = new Set(records.map((record) => record.id));
      const back = [...ids].flatMap((id) => taken.current.get(id) ?? []);
      setGone((current) => new Set([...current].filter((id) => !ids.has(id))));
      setLoaded((current) => mergeRows(back, current, new Set()));
    },
    onDone: changed,
  });

  React.useEffect(
    () => sheet.setDeleteHandler((id) => remove([{ id }])),
    [sheet, remove],
  );

  // The save toast's Undo has deleted a record just saved: out of the list,
  // and kept out if a refresh still carries it.
  const forget = React.useCallback(
    (id: string) => {
      willLeave([id]);
      setGone((current) => new Set([...current, id]));
      setLoaded((current) => current.filter((row) => row.id !== id));
      changed();
    },
    [changed],
  );
  React.useEffect(() => sheet.setForgetHandler(forget), [sheet, forget]);

  /** The page being fetched, so two askers share one. */
  const fetching = React.useRef<Promise<boolean> | null>(null);
  const [failed, setFailed] = React.useState(false);

  /** One more page. False when it did not come. */
  const loadNext = React.useCallback((): Promise<boolean> => {
    if (fetching.current) return fetching.current;
    const scope = now.current.scopeKey;

    const run = async () => {
      setFailed(false);
      try {
        // Counted from what is on screen rather than a stored offset: a
        // delete or an add shifts the server's order, and a stale offset
        // would skip a record for good.
        const result = await loadMoreTransactions({
          year,
          month,
          offset: now.current.loaded.length,
          filters: now.current.window.filters,
        });
        if (now.current.scopeKey !== scope) return false;
        if (!result.ok) {
          setFailed(true);
          return false;
        }
        const next = mergeRows(
          now.current.loaded,
          result.data.rows,
          now.current.gone,
        );
        // Here as well as in state, for a caller that asks for another page
        // before this one has been drawn.
        now.current.loaded = next;
        now.current.more = result.data.hasMore;
        setLoaded(next);
        setMore(result.data.hasMore);
        return true;
      } catch (thrown) {
        console.error("[records]", thrown);
        setFailed(true);
        return false;
      }
    };

    const asked = run().finally(() => {
      fetching.current = null;
    });
    fetching.current = asked;
    return asked;
  }, [year, month]);

  /** Loads down to a day, for a jump further than the list reaches. */
  const reach = React.useCallback(
    async (day: string) => {
      for (;;) {
        const last = now.current.loaded.at(-1);
        if (!now.current.more || (last && localDay(last, timeZone) < day)) {
          return;
        }
        if (!(await loadNext())) return;
      }
    },
    [loadNext, timeZone],
  );

  /** Moves records to one account, with one Undo. True when it went. */
  async function move(records: TransactionRow[], accountId: string) {
    const name =
      accounts.find((account) => account.id === accountId)?.name ??
      "that account";
    try {
      const result = await moveTransactions({
        ids: records.map((row) => row.id),
        accountId,
      });
      if (!result.ok) {
        toast.error(result.error);
        return false;
      }

      // Shown where they now are: a row from a later page is not fetched
      // again, and one an account filter no longer matches leaves the list.
      const went = new Set(
        records
          .filter((row) => row.toAccountId !== accountId)
          .map((row) => row.id),
      );
      setLoaded((current) =>
        current.flatMap((row) => {
          if (!went.has(row.id)) return [row];
          const next = { ...row, accountId, accountName: name };
          return belongs(next, now.current.window) === false ? [] : [next];
        }),
      );
      router.refresh();
      changed();

      const { moved, stayed } = result.data;
      const undo = async () => {
        // Back to where each came from, in one call: a half undone move is
        // worse than none.
        try {
          const undone = await returnTransactions({
            moves: records.map((row) => ({
              id: row.id,
              accountId: row.accountId,
            })),
          });
          if (!undone.ok) {
            toast.error(undone.error);
            return;
          }
          setLoaded((current) => mergeRows(records, current, now.current.gone));
          changed();
        } catch (thrown) {
          console.error("[records]", thrown);
          toast.error("Could not undo that. Check your connection.");
        } finally {
          router.refresh();
        }
      };

      toast.success(
        `${moved === 1 ? "1 record" : `${moved} records`} moved to ${name}`,
        {
          description:
            stayed > 0
              ? `${stayed === 1 ? "1 transfer" : `${stayed} transfers`} into ${name} stayed as ${stayed === 1 ? "it was" : "they were"}`
              : undefined,
          action:
            moved > 0
              ? { label: "Undo", onClick: () => void undo() }
              : undefined,
        },
      );
      return true;
    } catch (thrown) {
      console.error("[records]", thrown);
      toast.error("Could not move those. Check your connection.");
      return false;
    }
  }

  return {
    visible,
    more,
    failed,
    gone,
    changes,
    remove,
    loadNext,
    reach,
    move,
    refresh: useRefresh(pending, startTransition),
  };
}

/**
 * A refresh that finishes when the refresh finishes.
 *
 * router.refresh() returns nothing, so the only sign that the answer has
 * arrived and painted is the transition going from pending back to idle.
 * That keeps the pull indicator up for as long as the work takes.
 */
function useRefresh(
  pending: boolean,
  startTransition: React.TransitionStartFunction,
) {
  const router = useRouter();
  const running = React.useRef<{
    resolve: () => void;
    started: boolean;
    timers: number[];
  } | null>(null);

  const settle = React.useCallback(() => {
    const current = running.current;
    if (!current) return;
    for (const timer of current.timers) window.clearTimeout(timer);
    running.current = null;
    current.resolve();
  }, []);

  React.useEffect(() => {
    const current = running.current;
    if (!current) return;
    if (pending) current.started = true;
    else if (current.started) settle();
  }, [pending, settle]);

  return React.useCallback(
    () =>
      new Promise<void>((resolve) => {
        // A pull while one is running joins it rather than starting another.
        settle();
        running.current = {
          resolve,
          started: false,
          timers: [
            // A transition with nothing to fetch can end before React ever
            // calls it pending, and one that starts may never end.
            window.setTimeout(() => {
              if (running.current && !running.current.started) settle();
            }, 600),
            window.setTimeout(settle, 10_000),
          ],
        };
        startTransition(() => router.refresh());
      }),
    [router, settle, startTransition],
  );
}
