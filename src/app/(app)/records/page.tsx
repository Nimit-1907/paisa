import type { Metadata, Viewport } from "next";

import { ActivityScreen } from "@/components/activity/activity-screen";
import { PageShell } from "@/components/layout/page-shell";
import { GROUND_BAR } from "@/lib/brand";
import { cycleBounds } from "@/lib/cycle";
import { daysBetween } from "@/lib/day-bars";
import { toAccountOptions, toCategoryOptions } from "@/lib/entry-options";
import { parseFilters } from "@/lib/filter-params";
import { countFilters } from "@/lib/filter-summary";
import { getMonthContext } from "@/lib/month-param";
import { getActiveAccounts } from "@/lib/queries/accounts";
import { getActiveCategories } from "@/lib/queries/categories";
import {
  getMonthTransactions,
  getRecordSums,
} from "@/lib/queries/transactions";
import { rangeLabel } from "@/lib/records-window";
import { getPendingSmsCount } from "@/lib/queries/sms";
import { localToday } from "@/lib/recurring-check";
import { transactionFiltersSchema } from "@/lib/schemas/transactions";

export const viewport: Viewport = { themeColor: GROUND_BAR };

export const metadata: Metadata = { title: "Activity" };

/** Nearly every month whole, so a jump to any day has it there already. */
const MONTH_ROWS = 200;

/*
 * No loading.tsx, on purpose: a Suspense boundary here held the month's
 * figures back until React revealed them after hydration, which was the
 * screen's largest paint. See `components/layout/list-screen-skeleton.tsx`.
 */

export default async function RecordsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const single = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );

  const { month, timeZone, currency, startDay } = await getMonthContext(
    single.m,
  );

  // Parsed through the same schema the actions use, so a hand-edited URL
  // cannot reach the query with something the filters do not allow.
  const parsed = transactionFiltersSchema.safeParse(parseFilters(single));
  const filters = parsed.success ? parsed.data : {};
  const today = localToday(timeZone);

  // A From or To date shows that range instead of the month on screen.
  const range =
    filters.from || filters.to
      ? { label: rangeLabel(filters.from, filters.to, today) }
      : null;

  const scope = {
    year: month.year,
    month: month.month,
    timeZone,
    decimals: currency.decimals,
    filters,
    startDay,
  };

  const [page, sums, accounts, categories, smsPending] = await Promise.all([
    getMonthTransactions(range ? scope : { ...scope, limit: MONTH_ROWS }),
    getRecordSums(scope),
    getActiveAccounts().then((result) => result.rows),
    getActiveCategories(),
    // Bank SMS waiting for review, for the line above the totals.
    getPendingSmsCount(),
  ]);

  const { startsOn, endsOn } = cycleBounds(month.year, month.month, startDay);

  return (
    // Reading width, and on a wide screen room for the record panel too.
    <PageShell ground className="lg:max-w-[1200px]">
      <ActivityScreen
        bounds={{ ...month, startDay }}
        days={daysBetween(startsOn, endsOn)}
        timeZone={timeZone}
        today={today}
        rows={page.rows}
        hasMore={page.hasMore}
        sums={sums}
        accounts={toAccountOptions(accounts)}
        categories={toCategoryOptions(categories)}
        filters={filters}
        filterCount={countFilters({ ...filters, types: undefined })}
        range={range}
        smsPending={smsPending}
      />
    </PageShell>
  );
}
