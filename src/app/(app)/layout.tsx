import { redirect } from "next/navigation";

import {
  APP_SHELL_ID,
  AppLockGuard,
  LockedApp,
} from "@/components/app-lock/app-lock-guard";
import { AtOnce } from "@/components/layout/at-once";
import { Dock } from "@/components/layout/dock";
import { KeyboardShortcuts } from "@/components/layout/keyboard-shortcuts";
import { ThemeSync, type ThemeChoice } from "@/components/theme-sync";
import { RefreshWake } from "@/components/layout/refresh-wake";
import { SkipLink } from "@/components/layout/skip-link";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { ReminderKeeper } from "@/components/pwa/reminder-keeper";
import { ProfileProvider } from "@/components/profile-provider";
import { RecordSheetProvider } from "@/components/records/record-sheet-provider";
import { InvestmentsDueToast } from "@/components/investments/investments-due-toast";
import { RecurringCreatedToast } from "@/components/recurring/recurring-created-toast";
import { getAppLockState } from "@/lib/app-lock";
import { DEFAULT_START_DAY } from "@/lib/cycle";
import { localToday } from "@/lib/dates";
import { DEFAULT_TIME_ZONE } from "@/lib/month-param";
import { toAccountOptions, toCategoryOptions } from "@/lib/entry-options";
import {
  currencyOf,
  getProfile,
  getSessionUser,
  needsOnboarding,
} from "@/lib/profile";
import {
  getActiveAccounts,
  getEntryDefaults,
  getNoteMemory,
  getPayeeSuggestions,
  getTagNames,
  getQuickAdds,
} from "@/lib/queries/accounts";
import { getMonthLeft } from "@/lib/queries/budgets";
import { getActiveCategories } from "@/lib/queries/categories";
import { runDueRecurring } from "@/lib/recurring-check";
import { EMPTY_SHEET_DATA, type SheetData } from "@/lib/sheet-data";
import { reminderKeys } from "@/lib/reminders/keys";
import { LOGIN_PATH, ONBOARDING_PATH } from "@/lib/routes";

/**
 * App shell: bottom tab bar + FAB on phones, left sidebar from `lg` up, with
 * the content column capped at ~768px (CLAUDE.md).
 *
 * It is also the gate. Middleware already turns anonymous requests away, but
 * this layout is what every signed-in page renders through, so it is the one
 * place that can check the profile without a query per page.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, profile, lock] = await Promise.all([
    getSessionUser(),
    getProfile(),
    getAppLockState(),
  ]);

  if (!user) {
    redirect(LOGIN_PATH);
  }

  // A locked browser gets the lock screen and nothing else: the page under
  // it is never rendered, so none of its figures reach the HTML.
  if (lock.state === "locked" || lock.state === "signed_out") {
    return (
      <>
        <ThemeSync saved={themeOf(profile?.theme)} />
        <LockedApp
          length={lock.length}
          signedOut={lock.state === "signed_out"}
        />
      </>
    );
  }

  if (needsOnboarding(profile)) {
    redirect(ONBOARDING_PATH);
  }

  // The Add Record sheet's pickers, for every tab, started here and not
  // awaited: the page renders now and the sheet reads the promise with
  // use() when it arrives (RecordSheetProvider). Nobody opens the sheet in
  // the first 40ms, and every page used to wait those 40ms for it.
  //
  // A failure resolves, marked failed, rather than rejecting: Add says it
  // could not load and offers a retry, instead of the whole screen
  // becoming an error page over a picker.
  const sheetData: Promise<SheetData> = Promise.all([
    getActiveAccounts(),
    getActiveCategories(),
    getEntryDefaults(),
    getQuickAdds(),
    getNoteMemory(),
    getPayeeSuggestions(),
    getTagNames(),
    getMonthLeft(
      localToday(profile?.timezone ?? DEFAULT_TIME_ZONE),
      profile?.month_start_day ?? DEFAULT_START_DAY,
    ),
  ])
    .then(
      ([
        accountData,
        categories,
        entryDefaults,
        quickAdds,
        noteHints,
        payeeHints,
        tagNames,
        monthLeft,
      ]) => ({
        // With balances: this is the list the transfer sheet picks From
        // from, and it warns when an account cannot cover the amount.
        accounts: toAccountOptions(accountData.rows, { withBalances: true }),
        balancesKnown: accountData.balancesKnown,
        categories: toCategoryOptions(categories),
        entryDefaults,
        quickAdds,
        noteHints,
        payeeHints,
        tagNames,
        monthLeft,
      }),
    )
    .catch((thrown: unknown) => {
      console.error("[layout]", thrown);
      return { ...EMPTY_SHEET_DATA, failed: true };
    });

  // Still awaited: it is the one thing here that writes, it does nothing
  // (2ms) on any page but the first of a new day, and its toast says what
  // it posted.
  const due = await runDueRecurring();
  const keys = reminderKeys();
  const guarded = lock.state === "open" || lock.state === "fresh";

  return (
    <ProfileProvider
      currency={currencyOf(profile)}
      haptics={profile?.haptics ?? true}
      showPaise={profile?.show_paise ?? false}
      displayName={profile?.display_name ?? ""}
      email={user.email ?? ""}
      timeZone={profile?.timezone ?? "Asia/Kolkata"}
      weekStart={profile?.week_start ?? 1}
      monthStart={profile?.month_start_day ?? DEFAULT_START_DAY}
    >
      <RecordSheetProvider
        timeZone={profile?.timezone ?? "Asia/Kolkata"}
        data={sheetData}
        firstRecordSeen={profile?.first_record_seen ?? true}
      >
        <ThemeSync saved={themeOf(profile?.theme)} />
        <RefreshWake />
        {keys ? (
          <ReminderKeeper userId={user.id} publicKey={keys.publicKey} />
        ) : null}
        {/* Inert from the first paint when there is a lock; the guard below
            opens it. */}
        <div id={APP_SHELL_ID} className="min-h-dvh" inert={guarded}>
          <SkipLink />
          <SidebarNav />

          <div className="lg:pl-64">
            {/*
              No width or gutter here any more: each page says how wide it
              should be through `PageShell`, because a screen you read down
              and a screen you scan across want different answers.
            */}
            <main id="main" className="pb-dock w-full lg:pb-16">
              <AtOnce>{children}</AtOnce>
            </main>
          </div>

          {/* One piece of fixed furniture: the dock carries the Add
              button, so the separate FAB is gone. */}
          <Dock />
          <KeyboardShortcuts />
          <RecurringCreatedToast created={due.records} />
          <InvestmentsDueToast
            instalments={due.instalments}
            matured={due.matured}
          />
        </div>
        {guarded ? (
          <AppLockGuard length={lock.length} fresh={lock.state === "fresh"} />
        ) : null}
      </RecordSheetProvider>
    </ProfileProvider>
  );
}

/** The profile column is text; null, or anything unexpected, is no choice. */
function themeOf(value: string | null | undefined): ThemeChoice | null {
  return value === "light" || value === "dark" || value === "system"
    ? value
    : null;
}
