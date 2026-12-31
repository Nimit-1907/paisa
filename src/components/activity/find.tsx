"use client";

import * as React from "react";

import { searchRecords } from "@/actions/transactions";
import {
  TypedRecord,
  useTypedRecord,
} from "@/components/activity/typed-record";
import { Plus, Search, X } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useBackLayer } from "@/hooks/use-back-layer";
import { dateFormat } from "@/lib/date-format";
import { localDay } from "@/lib/record-list";
import { dayName } from "@/lib/day-name";
import { isOverlayOpen } from "@/lib/keyboard";
import type { TransactionRow } from "@/lib/queries/transactions";
import {
  forgetSearches,
  recentSearches,
  rememberSearch,
} from "@/lib/recent-searches";
import { groupByMonth, monthBars } from "@/lib/search-groups";
import type { SearchReason } from "@/lib/search-query";
import { animateOnceDrawn, wantsLessMotion } from "@/lib/motion";
import { takeSearchTap } from "@/lib/search-from";
import { cn } from "@/lib/utils";

/** How long typing has to pause before the field searches by itself. */
const LIVE_DELAY = 300;

const MONTH = dateFormat({ timeZone: "UTC", month: "long" });
const SHORT = dateFormat({ timeZone: "UTC", month: "short" });
const monthDate = (key: string) => new Date(`${key}-01T00:00:00Z`);

type Results = {
  term: string;
  rows: TransactionRow[];
  reasons: Record<string, SearchReason>;
  matchCount: number;
  hasMore: boolean;
  income: bigint;
  expense: bigint;
};

/**
 * One field that finds a record in any month, or adds one.
 *
 * It takes the place of the header and the month rather than opening over
 * them: words search every month, an amount first is a record to add, and
 * the answer to "how much have I spent on this" is a total with its months
 * under it.
 *
 * Matches appear as you type, once two letters have sat still. Only a
 * deliberate search, Enter or an opened result, is remembered in Recent, so
 * "sw" and "swi" never land there.
 */
export function Find({
  initial,
  timeZone,
  today,
  gone,
  changes,
  row,
  onClose,
}: {
  /** What to search for; empty for a blank field. A new object asks again. */
  initial: { term: string };
  timeZone: string;
  today: string;
  /** Records deleted since the search answered. */
  gone: ReadonlySet<string>;
  /** Goes up when a record changes, so the totals here are asked for again. */
  changes: number;
  /** One result, drawn as the list draws it. */
  row: (
    record: TransactionRow,
    context: { when: string; term: string; onOpened: () => void },
  ) => React.ReactNode;
  onClose: () => void;
}) {
  const [query, setQuery] = React.useState(initial.term);
  const [recent, setRecent] = React.useState<string[]>([]);
  const [results, setResults] = React.useState<Results | null>(null);
  const [searching, setSearching] = React.useState(initial.term.trim() !== "");
  const [error, setError] = React.useState<string | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const typed = useTypedRecord(query, timeZone);

  useBackLayer(true, onClose);

  // The button that was tapped becomes the field: it opens out from there
  // and its icon slides to the front.
  const field = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const from = takeSearchTap();
    const node = field.current;
    if (!from || !node || wantsLessMotion()) return;
    const box = node.getBoundingClientRect();
    const near = Math.max(0, from.left - box.left);
    const far = Math.max(0, box.right - from.right);
    const timing = { duration: 300, easing: "cubic-bezier(0.2, 0, 0, 1)" };
    const icon = node.querySelector("[data-glass]");
    const close = node.querySelector("button");
    animateOnceDrawn(
      node,
      [
        { clipPath: `inset(0 ${far}px 0 ${near}px round 22px)` },
        { clipPath: "inset(0 0 0 0 round 12px)" },
      ],
      timing,
    );
    if (icon) {
      animateOnceDrawn(
        icon,
        [{ transform: `translateX(${near - 3}px)` }, { transform: "none" }],
        timing,
      );
    }
    // The words come along behind the icon.
    if (input.current) {
      animateOnceDrawn(
        input.current,
        [{ textIndent: `${near - 3}px` }, { textIndent: "0px" }],
        timing,
      );
    }
    // What is under it comes in with it, not all at once before it.
    for (const part of node.closest("[role=search]")?.children ?? []) {
      if (!part.contains(node)) {
        animateOnceDrawn(part, [{ opacity: 0 }, { opacity: 1 }], timing);
      }
    }
    if (close) {
      animateOnceDrawn(
        close,
        [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }],
        timing,
      );
    }
  }, []);

  /*
   * Which search is the current one. Typing "rent" and then "swiggy" can
   * answer in either order, and the slower finishing last would put rent's
   * results under swiggy's term. A stale ticket drops its answer.
   */
  const ticket = React.useRef(0);
  /** The term whose answer is on screen or on its way. */
  const searched = React.useRef("");

  const search = React.useCallback(async (term: string) => {
    const mine = (ticket.current += 1);
    searched.current = term;
    setSearching(true);
    setError(null);
    try {
      const result = await searchRecords({ term });
      if (ticket.current !== mine) return;
      if (!result.ok) {
        setError(result.error);
        setResults(null);
        return;
      }
      setResults({
        ...result.data,
        term,
        income: BigInt(result.data.income),
        expense: BigInt(result.data.expense),
      });
    } catch (thrown) {
      if (ticket.current !== mine) return;
      console.error("[records]", thrown);
      setError("Check your connection, then try again.");
      setResults(null);
    } finally {
      if (ticket.current === mine) setSearching(false);
    }
  }, []);

  React.useEffect(() => {
    setQuery(initial.term);
    // Read here and not while rendering: the server has no localStorage.
    setRecent(recentSearches());
    if (initial.term.trim()) void search(initial.term.trim());
    // A keyboard over the answer to a tapped "All 22 times" is in the way.
    else input.current?.focus({ preventScroll: true });
  }, [initial, search]);

  const term = query.trim();
  React.useEffect(() => {
    if (term.length < 2) {
      // An empty field has no answer, and one letter matches half of it.
      ticket.current += 1;
      searched.current = "";
      setResults(null);
      setError(null);
      setSearching(false);
      return;
    }
    if (term === searched.current) return;
    const id = window.setTimeout(() => void search(term), LIVE_DELAY);
    return () => window.clearTimeout(id);
  }, [term, search]);

  const asked = React.useRef(changes);
  React.useEffect(() => {
    if (asked.current === changes) return;
    asked.current = changes;
    if (searched.current) void search(searched.current);
  }, [changes, search]);

  const close = React.useRef(onClose);
  close.current = onClose;
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Escape belongs to whatever is on top.
      if (isOverlayOpen()) return;
      event.preventDefault();
      close.current();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function say(text: string) {
    setQuery(text);
    setRecent(rememberSearch(text));
    void search(text);
  }

  function onEnter() {
    if (typed) {
      if (typed.ready || typed.note) void typed.save();
      return;
    }
    if (!term) return;
    setRecent(rememberSearch(term));
    if (term !== searched.current) void search(term);
    // The keyboard goes, so what was found can be seen.
    input.current?.blur();
  }

  const remember = () => {
    if (results) setRecent(rememberSearch(results.term));
  };

  return (
    <div role="search" className="pb-6">
      <div className="pt-safe">
        <div className="pt-2 lg:pt-5">
          <div ref={field} className="relative">
            <Search
              data-glass=""
              className="text-text-secondary pointer-events-none absolute bottom-3.5 left-3.5 size-[22px]"
              aria-hidden="true"
            />
            <Input
              ref={input}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                onEnter();
              }}
              enterKeyHint={typed ? "done" : "search"}
              autoComplete="off"
              maxLength={100}
              aria-label="Search every month, or add a record"
              placeholder="Search, or add: 250 chai"
              // Chrome draws its own clear inside a search field.
              className="bg-surface h-[50px] w-full border-transparent pr-13 pl-12 text-base text-ellipsis [&::-webkit-search-cancel-button]:appearance-none"
            />
            <button
              type="button"
              aria-label="Close search"
              onClick={onClose}
              className="rounded-control absolute right-[3px] bottom-[3px] flex size-11 items-center justify-center"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {typed ? (
        <div className="pt-3">
          <TypedRecord typed={typed} />
        </div>
      ) : null}

      {!term ? (
        <Suggestions
          recent={recent}
          onSay={say}
          onExample={() => {
            setQuery("250 chai");
            input.current?.focus();
          }}
          onForget={() => {
            forgetSearches();
            setRecent([]);
          }}
        />
      ) : error ? (
        <ErrorState
          title="That search did not go through"
          description={error}
          onRetry={() => void search(term)}
        />
      ) : results ? (
        <div
          className={cn(
            "transition-opacity duration-150 motion-reduce:transition-none",
            (searching || results.term !== term) && "opacity-60",
          )}
        >
          <Answer
            results={{
              ...results,
              rows: results.rows.filter((record) => !gone.has(record.id)),
            }}
            timeZone={timeZone}
            today={today}
            adding={typed !== null}
            row={(record, context) =>
              row(record, { ...context, onOpened: remember })
            }
          />
        </div>
      ) : searching ? (
        <p
          role="status"
          className="text-text-secondary flex items-center justify-center gap-2 py-12"
        >
          <Spinner className="size-5" />
          Searching every month
        </p>
      ) : null}
    </div>
  );
}

function Suggestions({
  recent,
  onSay,
  onExample,
  onForget,
}: {
  recent: string[];
  onSay: (term: string) => void;
  onExample: () => void;
  onForget: () => void;
}) {
  return (
    <>
      {recent.length > 0 ? (
        <section className="pt-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Recent searches</h2>
            <button
              type="button"
              onClick={onForget}
              className="text-text-secondary hoverable:text-text rounded-control -mr-2 min-h-11 px-2 text-sm font-semibold"
            >
              Clear
            </button>
          </div>
          <ul className="divide-hairline divide-y">
            {recent.map((term) => (
              <li key={term}>
                <button
                  type="button"
                  onClick={() => onSay(term)}
                  className="hoverable:bg-surface flex min-h-[52px] w-full items-center gap-3 text-left"
                >
                  <Search
                    className="text-text-secondary size-[22px] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 truncate">{term}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="pt-4">
        <h2 className="font-semibold">Add by typing</h2>
        <button
          type="button"
          onClick={onExample}
          className="hoverable:bg-surface flex min-h-[60px] w-full items-center gap-3 text-left"
        >
          <Plus
            className="text-text-secondary size-[22px] shrink-0"
            aria-hidden="true"
          />
          <span>
            <span className="block font-semibold">250 chai</span>
            <span className="text-text-secondary block text-sm">
              The amount first, then what it was for
            </span>
          </span>
        </button>
      </section>
    </>
  );
}

/** The answer: a total, its last six months, then the records by month. */
function Answer({
  results,
  timeZone,
  today,
  adding,
  row,
}: {
  results: Results;
  timeZone: string;
  today: string;
  /** The field is a record being typed: its matches are only a footnote. */
  adding: boolean;
  row: (
    record: TransactionRow,
    context: { when: string; term: string },
  ) => React.ReactNode;
}) {
  const { rows, term, expense, income, hasMore, matchCount, reasons } = results;
  const months = React.useMemo(
    () => groupByMonth(rows, timeZone),
    [rows, timeZone],
  );

  if (rows.length === 0) {
    if (adding) return null;
    return (
      <EmptyState
        icon={Search}
        title={`Nothing for “${term}”`}
        description="Try a name, a category or an account. To add a record, start with the amount."
      />
    );
  }

  const kind = expense > 0n || income === 0n ? "expense" : "income";
  const moved = rows.reduce((sum, each) => sum + BigInt(each.amount), 0n);
  const [total, verb] =
    expense > 0n
      ? [expense, "spent"]
      : income > 0n
        ? [income, "received"]
        : [moved, "moved"];
  const oldest = months.at(-1)!.key;
  const since = `${MONTH.format(monthDate(oldest))}${
    oldest.slice(0, 4) === today.slice(0, 4) ? "" : ` ${oldest.slice(0, 4)}`
  }`;
  const bars = monthBars(months, kind, today.slice(0, 7), !hasMore);
  const most = bars?.reduce(
    (top, bar) => (bar.amount > top ? bar.amount : top),
    1n,
  );

  return (
    <div className="pt-4">
      {adding ? null : (
        <div role="status">
          {hasMore && total === moved ? null : (
            <p className="text-[32px] leading-[1.2] font-semibold tracking-[-0.03em]">
              <Amount value={total} signDisplay="never" whole />{" "}
              <span className="text-base font-medium tracking-normal">
                {verb}
              </span>
            </p>
          )}
          <p className="text-text-secondary">
            {hasMore
              ? `${matchCount} times, the newest ${rows.length} below`
              : matchCount === 1
                ? `Once, in ${since}`
                : `${matchCount} times since ${since}`}
            {expense > 0n && income > 0n ? (
              <>
                {", and "}
                <Amount value={income} signDisplay="never" whole /> received
              </>
            ) : null}
          </p>
        </div>
      )}

      {bars && !adding ? (
        <div aria-hidden="true" className="mt-4 flex items-end gap-2">
          {bars.map((bar) => (
            <div
              key={bar.key}
              className={cn(
                "text-text-secondary flex-1 text-center text-xs",
                !bar.known && "opacity-45",
              )}
            >
              <div
                className={cn(
                  "mb-1 rounded-[5px]",
                  bar.key === today.slice(0, 7) ? "bg-accent" : "bg-day-bar",
                )}
                style={{
                  height: `${Math.max(3, (Number(bar.amount) / Number(most)) * 48)}px`,
                }}
              />
              {SHORT.format(monthDate(bar.key))}
            </div>
          ))}
        </div>
      ) : null}

      {months.map((group) => {
        const sum = kind === "expense" ? group.expense : group.income;
        return (
          <section key={group.key} aria-label={group.label}>
            <div className="flex items-baseline justify-between gap-3 border-b pt-5 pb-2">
              <h2 className="text-base font-semibold">{group.label}</h2>
              {sum > 0n ? (
                <span className="text-text-secondary text-sm font-semibold">
                  <Amount value={sum} signDisplay="never" whole />
                </span>
              ) : null}
            </div>
            <ul className="divide-hairline divide-y">
              {group.rows.map((record) => (
                <li key={record.id}>
                  {row(record, {
                    term,
                    when: when(record, reasons[record.id], timeZone, today),
                  })}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/**
 * "Fri 4 Dec", and who was paid when that is why it is here: a row with a
 * note shows the note, and the match would otherwise be nowhere on it.
 */
function when(
  record: TransactionRow,
  reason: SearchReason | undefined,
  timeZone: string,
  today: string,
): string {
  const day = dayName(localDay(record, timeZone), today);
  return reason === "payee" && record.note && record.payee
    ? `${day}, ${record.payee}`
    : day;
}
