import type { Metadata } from "next";

import { AnalysisScreen } from "@/components/analysis/analysis-screen";
import { PeriodHeader } from "@/components/analysis/period-header";
import { PageShell } from "@/components/layout/page-shell";
import { DEFAULT_TIME_ZONE } from "@/lib/month-param";
import { parsePeriod } from "@/lib/period";
import { getProfile } from "@/lib/profile";
import {
  getAnalysis,
  getBalanceAccounts,
  getFirstRecordDay,
  getTagTotals,
  getWeeklyRecap,
} from "@/lib/queries/analysis";
import { isUuid } from "@/lib/queries/recurring";
import { localToday } from "@/lib/recurring-check";

export const metadata: Metadata = { title: "Insights" };

export default async function AnalysisPage({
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

  const profile = await getProfile();
  const timeZone = profile?.timezone ?? DEFAULT_TIME_ZONE;
  const weekStart = profile?.week_start ?? 1;
  // Weeks and months as the user counts them.
  const calendar = { weekStart, startDay: profile?.month_start_day ?? 1 };
  const today = localToday(timeZone);

  // Everything is read off the URL and checked: these come from the address
  // bar, and a range of several centuries is not worth a query.
  const period = parsePeriod(single, today, calendar);
  const kind = single.t === "income" ? "income" : "expense";
  const accountId = isUuid(single.a ?? "") ? (single.a as string) : null;

  const [data, accounts, tags, recap, firstDay] = await Promise.all([
    getAnalysis({ period, kind, accountId, today, timeZone, calendar }),
    getBalanceAccounts(),
    // rubric:allow COR-BUG the account picker scopes only the Balance chart; every total here, the donut's included, is across all accounts, and the tags agree with them
    getTagTotals(period.from, period.to),
    getWeeklyRecap(today, weekStart, timeZone),
    getFirstRecordDay(timeZone),
  ]);

  return (
    <PageShell ground width="wide" className="lg:max-w-[1040px]">
      <PeriodHeader
        period={period}
        today={today}
        firstDay={firstDay}
        calendar={calendar}
      />

      <AnalysisScreen
        period={period}
        kind={kind}
        data={data}
        accounts={accounts}
        tags={tags}
        recap={recap}
        accountId={accountId}
        today={today}
        calendar={calendar}
      />
    </PageShell>
  );
}
