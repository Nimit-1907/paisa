"use client";

import * as React from "react";

import { useRouter, useSearchParams } from "next/navigation";

import { ActivityHeader } from "@/components/activity/activity-header";
import { DayStrip } from "@/components/activity/day-strip";
import { Find } from "@/components/activity/find";
import { Ledger, LoadMore } from "@/components/activity/ledger";
import { SelectionBar } from "@/components/activity/selection-bar";
import { TotalsBar } from "@/components/activity/totals-bar";
import { useRecordList } from "@/components/activity/use-record-list";
import { ReceiptText, SlidersHorizontal } from "@/components/icons";
import { ActiveFilters } from "@/components/records/active-filters";
import { PullToRefresh } from "@/components/records/pull-to-refresh";
import {
  RecordDetail,
  RecordDetailPanel,
} from "@/components/records/record-detail";
import { RecordRow } from "@/components/records/record-row";
import type {
  AccountOption,
  CategoryOption,
} from "@/components/records/record-sheet";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { SmsReviewLine } from "@/components/records/sms-review-line";
import { TimeZoneBanner } from "@/components/records/time-zone-banner";
import {
  useClearFilters,
  useRemoveFilter,
} from "@/components/records/use-clear-filters";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { BackLayers, closeThen, useBackLayer } from "@/hooks/use-back-layer";
import { useIsDesktop } from "@/hooks/use-media-query";
import {
  type MonthBounds,
  useMonthKeys,
  useMonthNav,
} from "@/hooks/use-month-nav";
import { shownTints } from "@/lib/category-tints";
import { dateFormat } from "@/lib/date-format";
import { type DaySums, type Kind, sumByDay } from "@/lib/day-bars";
import type { RecordSums, TransactionRow } from "@/lib/queries/transactions";
import { draftOf } from "@/lib/record-draft";
import { groupByDay, localDay } from "@/lib/record-list";
import {
  PICK_LIMIT,
  type TransactionFilters,
} from "@/lib/schemas/transactions";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { lazySheet } from "@/components/shared/lazy-sheet";

const FiltersSheet = lazySheet(() =>
  import("@/components/records/filters-sheet").then(
    (file) => file.FiltersSheet,
  ),
);
const MoveRecordsSheet = lazySheet(() =>
  import("@/components/records/move-records-sheet").then(
    (file) => file.MoveRecordsSheet,
  ),
);

const MONTH = dateFormat({ timeZone: "UTC", month: "long" });
const KINDS: Kind[] = ["expense", "income", "transfer"];

export type ActivityScreenProps = {
  /** The month on screen, and the last one there is. */
  bounds: MonthBounds;
  /** Every day of it, `yyyy-mm-dd`. */
  days: string[];
  timeZone: string;
  /** Today where the user is, `yyyy-mm-dd`. */
  today: string;
  rows: TransactionRow[];
  hasMore: boolean;
  /** Over every record the filters match, the chosen type left out. */
  sums: RecordSums;
  accounts: AccountOption[];
  categories: CategoryOption[];
  filters: TransactionFilters;
  /** How many filters are on besides the type. */
  filterCount: number;
  /** Set while the filters' dates show a range instead of the month. */
  range: { label: string } | null;
  /** Bank SMS waiting for review. */
  smsPending: number;
};

/**
 * Activity: every record of a month, and the way to any one of them.
 *
 * From the top: the month, what it came to, a bar for every day, and the
 * records. Each is also the control for what is under it. The month chooses
 * another month, a total narrows to its kind, a bar goes to its day.
 */
export function ActivityScreen({
  bounds,
  days,
  timeZone,
  today,
  rows,
  hasMore,
  sums,
  accounts,
  categories,
  filters,
  filterCount,
  range,
  smsPending,
}: ActivityScreenProps) {
  const router = useRouter();
  const params = useSearchParams();
  const sheet = useRecordSheet();
  const isDesktop = useIsDesktop();
  const clearFilters = useClearFilters();
  const removeFilter = useRemoveFilter();
  const nav = useMonthNav(bounds);
  const { year, month } = bounds;
  const name = MONTH.format(new Date(Date.UTC(year, month - 1, 1)));
  const filtered = filterCount > 0 || Boolean(filters.types?.length);

  /**
   * What the search was opened on, or null while the month is showing. An
   * object, so asking for the same term again is asked again.
   */
  const [finding, setFinding] = React.useState<{ term: string } | null>(() =>
    params.get("search") === "1" ? { term: params.get("term") ?? "" } : null,
  );
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [moveOpen, setMoveOpen] = React.useState(false);
  const [moving, setMoving] = React.useState(false);

  const list = useRecordList({
    year,
    month,
    rows,
    hasMore,
    filters,
    from: range ? (filters.from ?? "") : days[0]!,
    to: range ? (filters.to ?? "") : days.at(-1)!,
    timeZone,
    accounts,
    categories,
    onCreated: () => {
      if (finding === null) return;
      // Typed into the search field: show it where it went, in this month
      // with nothing filtered out.
      closeThen(
        () => setFinding(null),
        () => {
          window.scrollTo({ top: 0, behavior: "instant" });
          if (!nav.isCurrent || filtered) {
            router.replace("/records", { scroll: false });
          }
        },
      );
    },
  });
  const { visible, more } = list;

  /*
   * `?add=1` and `?search=1&term=` open something on arrival: setup's first
   * record, and a search from any other screen. They are taken off the
   * address at once, so a reload or a Back does not open them again.
   */
  const ready = sheet.ready;
  React.useEffect(() => {
    const add = params.get("add") === "1";
    const search = params.get("search") === "1";
    if (!add && !search) return;
    if (search) {
      const term = params.get("term") ?? "";
      // On arrival it is already open on this one: not searched twice.
      setFinding((now) => (now?.term === term ? now : { term }));
    }
    if (add) sheet.openAdd();
    const rest = new URLSearchParams(params.toString());
    for (const key of ["add", "search", "term"]) rest.delete(key);
    const query = rest.toString();
    window.history.replaceState(
      null,
      "",
      query ? `/records?${query}` : "/records",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, ready]);

  // Search takes the page's place, and the page comes back where it was.
  const left = React.useRef(0);
  const searching = finding !== null;
  const wasSearching = React.useRef(searching);
  React.useLayoutEffect(() => {
    if (wasSearching.current === searching) return;
    wasSearching.current = searching;
    window.scrollTo({ top: searching ? 0 : left.current, behavior: "instant" });
  }, [searching]);
  function find(term: string) {
    left.current = searching ? left.current : window.scrollY;
    setFinding({ term });
    if (searching) window.scrollTo({ top: 0, behavior: "instant" });
  }

  // Another month starts at its top, and with nothing picked.
  const monthKey = `${year}-${month}`;
  const shownMonth = React.useRef(monthKey);
  React.useLayoutEffect(() => {
    if (shownMonth.current === monthKey) return;
    shownMonth.current = monthKey;
    setPicking(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [monthKey]);

  /* The type, chosen in the totals: shown at once, fetched behind it. */
  const [choosing, startChoosing] = React.useTransition();
  const [types, showTypes] = React.useOptimistic<readonly Kind[]>(
    filters.types ?? [],
  );
  function choose(kind: Kind) {
    const next = types.length === 1 && types[0] === kind ? [] : [kind];
    const query = new URLSearchParams(params.toString());
    if (next.length) query.set("type", next.join(","));
    else query.delete("type");
    startChoosing(() => {
      showTypes(next);
      router.replace(query.size ? `/records?${query}` : "/records", {
        scroll: false,
      });
    });
  }

  const shown = React.useMemo(
    () =>
      types.length
        ? visible.filter((row) => types.includes(row.type))
        : visible,
    [visible, types],
  );
  const groups = React.useMemo(
    () => groupByDay(shown, timeZone, today),
    [shown, timeZone, today],
  );

  /*
   * Once every record is loaded the figures come from the rows themselves,
   * so they move the moment one is added or deleted. The kinds this list
   * leaves out, and a list still loading, take the server's.
   */
  const live = React.useMemo(() => {
    if (more) return sums;
    const own = sumByDay(
      visible.map((row) => ({
        type: row.type,
        amount: BigInt(row.amount),
        on: localDay(row, timeZone),
      })),
    );
    if (!filters.types?.length) return own;
    const has = (kind: Kind) => filters.types!.includes(kind);
    const pick = <T,>(mine: Record<Kind, T>, theirs: Record<Kind, T>) =>
      Object.fromEntries(
        KINDS.map((kind) => [kind, has(kind) ? mine[kind] : theirs[kind]]),
      ) as Record<Kind, T>;
    const zero: DaySums = { expense: "0", income: "0", transfer: "0" };
    const on = new Set([...Object.keys(own.days), ...Object.keys(sums.days)]);
    return {
      totals: pick(own.totals, sums.totals),
      counts: pick(own.counts, sums.counts),
      days: Object.fromEntries(
        [...on].map((day) => [
          day,
          pick(own.days[day] ?? zero, sums.days[day] ?? zero),
        ]),
      ),
    };
  }, [more, sums, visible, timeZone, filters.types]);

  /* The colour a category has here is the one it has on Home. */
  const tints = React.useMemo(
    () => shownTints(categories.filter((each) => each.kind === "expense")),
    [categories],
  );
  const painted = (record: TransactionRow): TransactionRow => {
    const tint = record.categoryId ? tints.get(record.categoryId) : undefined;
    return tint ? { ...record, categoryTint: tint } : record;
  };

  /*
   * The record that is open, by id: an edit saved from its sheet shows in
   * it, and it closes by itself when the record goes. One opened from a
   * search may not be in this month's list, so it is kept as well.
   *
   * Undefined until somebody opens or closes one: a wide screen then shows
   * the newest record beside the list rather than an empty panel.
   */
  const [openId, setOpenId] = React.useState<string | null | undefined>();
  const [found, setFound] = React.useState<TransactionRow | null>(null);
  const detailId =
    openId === undefined && isDesktop
      ? shown.find((row) => !row.id.startsWith("optimistic-"))?.id
      : openId;
  const detail =
    visible.find((row) => row.id === detailId) ??
    (found && found.id === detailId && !list.gone.has(found.id) ? found : null);

  /* Picking several: their ids, or null when not picking. */
  const [picking, setPicking] = React.useState<ReadonlySet<string> | null>(
    null,
  );
  useBackLayer(picking !== null, () => setPicking(null), true);
  const picked = picking ? shown.filter((row) => picking.has(row.id)) : [];
  const most = Math.min(shown.length, PICK_LIMIT);
  const allPicked = most > 0 && picked.length >= most;

  function toggle(id: string) {
    // From the rows on screen, so one a filter took away is not still picked.
    const next = new Set(picked.map((row) => row.id));
    if (next.has(id)) next.delete(id);
    else if (next.size < PICK_LIMIT) next.add(id);
    else toast.info(`That is ${PICK_LIMIT} picked, the most at once`);
    setPicking(next);
  }

  useMonthKeys(nav, !range && !searching && !picking);

  const edit = (record: TransactionRow) => {
    if (!isDesktop) setOpenId(null);
    setFound(null);
    sheet.openEdit(draftOf(record, timeZone));
  };
  const remove = (record: TransactionRow) => {
    if (record.id === detailId) setOpenId(null);
    list.remove([record]);
  };
  const open = (record: TransactionRow) => {
    setFound(record);
    setOpenId(record.id);
  };
  const detailActions = {
    onEdit: () => detail && edit(detail),
    onDelete: () => detail && remove(detail),
    onAll: (term: string) => {
      if (!isDesktop) setOpenId(null);
      find(term);
    },
  };

  const ledger = React.useRef<HTMLDivElement>(null);
  const busy = nav.pending || choosing;
  const kind = types[0] ?? "expense";
  const previous = MONTH.format(new Date(Date.UTC(year, month - 2, 1)));

  const strip = shown.length > 0 && !range;

  return (
    <BackLayers.Provider value={true}>
      <PullToRefresh onRefresh={list.refresh}>
        {/* On a wide screen, the list on the left and the record it is
            showing on the right. Below lg this is one column. */}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-7">
          <div className="min-w-0">
            {finding !== null ? (
              <Find
                initial={finding}
                timeZone={timeZone}
                today={today}
                gone={list.gone}
                changes={list.changes}
                onClose={() => setFinding(null)}
                row={(record, { when, term, onOpened }) => (
                  <RecordRow
                    inset
                    record={painted(record)}
                    when={when}
                    term={term}
                    selected={isDesktop && record.id === detailId}
                    onOpen={() => {
                      onOpened();
                      open(record);
                    }}
                    onEdit={() => edit(record)}
                    onDelete={() => remove(record)}
                  />
                )}
              />
            ) : (
              <>
                <ActivityHeader
                  name={name}
                  bounds={bounds}
                  range={range}
                  nav={nav}
                  onClearRange={() => removeFilter(["from", "to"])}
                  onSearch={() => find("")}
                />

                <TimeZoneBanner saved={timeZone} />

                {smsPending > 0 ? (
                  <div className="pt-1 pb-3">
                    <SmsReviewLine count={smsPending} />
                  </div>
                ) : null}

                {/* One card: the month as bars, then what it came to. The bars
                    stay when the rest has scrolled away. */}
                {strip ? (
                  <DayStrip
                    key={monthKey}
                    days={days}
                    sums={live.days}
                    kind={kind}
                    today={today}
                    list={ledger}
                    onReach={list.reach}
                    onSearch={() => find("")}
                  />
                ) : null}

                {visible.length > 0 || filtered ? (
                  <div
                    className={cn(
                      "panel mb-2 px-2 pb-2",
                      strip ? "rounded-b-card" : "rounded-card pt-2",
                    )}
                  >
                    <TotalsBar
                      totals={live.totals}
                      counts={live.counts}
                      chosen={types}
                      filters={filterCount}
                      onChoose={choose}
                      onFilter={() => setFiltersOpen(true)}
                    />
                    <ActiveFilters
                      filters={filters}
                      accounts={accounts}
                      categories={categories}
                      onRemove={removeFilter}
                      onClearAll={clearFilters}
                    />
                  </div>
                ) : null}

                <div ref={ledger}>
                  {shown.length > 0 ? (
                    <Ledger
                      days={groups}
                      today={today}
                      months={range !== null}
                      dimmed={busy}
                    >
                      {(record) => (
                        <RecordRow
                          inset
                          record={painted(record)}
                          pending={record.id.startsWith("optimistic-")}
                          highlight={record.id === sheet.lastSavedId}
                          selected={isDesktop && record.id === detailId}
                          selecting={picking !== null}
                          picked={picking?.has(record.id) ?? false}
                          onSelect={() => setPicking(new Set([record.id]))}
                          onOpen={() =>
                            picking ? toggle(record.id) : open(record)
                          }
                          onEdit={() => edit(record)}
                          onDelete={() => remove(record)}
                        />
                      )}
                    </Ledger>
                  ) : busy ? null : filtered ? (
                    <EmptyState
                      icon={SlidersHorizontal}
                      title="Nothing matches"
                      description={
                        range
                          ? "No record in these dates fits the filters."
                          : `No record in ${name} fits these filters.`
                      }
                      action={
                        <Button
                          variant="secondary"
                          size="main"
                          onClick={clearFilters}
                        >
                          Clear filters
                        </Button>
                      }
                    />
                  ) : nav.isCurrent ? (
                    <EmptyState
                      icon={ReceiptText}
                      title={`Nothing in ${name} yet`}
                      description="Type an amount and what it was for, like 250 chai."
                      action={
                        <Button size="main" onClick={() => find("250 chai")}>
                          Try it: 250 chai
                        </Button>
                      }
                    />
                  ) : (
                    <EmptyState
                      icon={ReceiptText}
                      title={`Nothing in ${name}`}
                      description="Nothing was recorded in this month."
                    />
                  )}

                  {shown.length > 0 && more ? (
                    <LoadMore
                      onVisible={() => void list.loadNext()}
                      failed={list.failed}
                    />
                  ) : null}
                </div>

                {!more && !range && !busy ? (
                  <div className="space-y-5 py-5">
                    {shown.length > 0 ? (
                      <p className="text-text-secondary text-center text-sm">
                        That is all of {name}.
                      </p>
                    ) : null}
                    <Button
                      variant="secondary"
                      size="main"
                      className="w-full"
                      onClick={() => nav.step(-1)}
                    >
                      Show {previous}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </div>

          {isDesktop ? (
            // Sticky on the grid cell itself: on the panel inside it, the
            // cell is exactly as tall as the panel, with nowhere to stick.
            <div className="sticky top-0 pt-7">
              <RecordDetailPanel
                record={detail ? painted(detail) : null}
                timeZone={timeZone}
                onClose={() => setOpenId(null)}
                {...detailActions}
              />
            </div>
          ) : null}
        </div>
      </PullToRefresh>

      <RecordDetail
        // On a wide screen the panel shows it; the sheet stays shut.
        record={!isDesktop && detail ? painted(detail) : null}
        timeZone={timeZone}
        onOpenChange={(next) => {
          if (!next) setOpenId(null);
        }}
        {...detailActions}
      />

      <FiltersSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        accounts={accounts}
        categories={categories}
        filters={filters}
        today={today}
        onSelect={shown.length > 0 ? () => setPicking(new Set()) : undefined}
      />

      {picking && !searching ? (
        <SelectionBar
          picked={picked}
          all={allPicked}
          onAll={() => {
            if (allPicked) {
              setPicking(new Set());
              return;
            }
            setPicking(new Set(shown.slice(0, most).map((row) => row.id)));
            if (shown.length > PICK_LIMIT) {
              toast.info(
                `The first ${PICK_LIMIT} are picked, the most at once`,
              );
            }
          }}
          onMove={() => setMoveOpen(true)}
          onDelete={() => {
            list.remove(picked);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      ) : null}

      <MoveRecordsSheet
        open={moveOpen}
        onOpenChange={setMoveOpen}
        count={picked.length}
        accounts={accounts}
        pending={moving}
        onMove={(accountId) => {
          setMoving(true);
          void list.move(picked, accountId).then((went) => {
            setMoving(false);
            if (!went) return;
            setMoveOpen(false);
            setPicking(null);
          });
        }}
      />
    </BackLayers.Provider>
  );
}
