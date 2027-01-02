import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { AppLockCard } from "@/components/settings/app-lock-card";
import { PreferencesCard } from "@/components/settings/preferences-card";
import { RemindersCard } from "@/components/settings/reminders-card";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { getAppLockState } from "@/lib/app-lock";
import { getProfile, getSessionUser } from "@/lib/profile";
import { DEFAULT_TIME_ZONE } from "@/lib/month-param";
import { reminderKeys } from "@/lib/reminders/keys";
import { LOGIN_PATH } from "@/lib/routes";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [profile, user, lock] = await Promise.all([
    getProfile(),
    getSessionUser(),
    getAppLockState(),
  ]);

  // The layout already guards this, but the form needs a user to be about.
  if (!user) redirect(LOGIN_PATH);

  const keys = reminderKeys();
  const theme =
    profile?.theme === "light" || profile?.theme === "dark"
      ? profile.theme
      : "system";

  return (
    <PageShell>
      <PageHeader title="Settings" />

      <SettingsScreen
        profile={{
          displayName: profile?.display_name ?? "",
          email: user.email ?? "",
          currencyCode: profile?.currency_code ?? "INR",
          decimals: profile?.decimal_places ?? 2,
          weekStart: profile?.week_start ?? 1,
          theme,
          timeZone: profile?.timezone ?? DEFAULT_TIME_ZONE,
          monthStartDay: profile?.month_start_day ?? 1,
        }}
        preferences={
          <div className="space-y-4">
            {keys ? (
              <RemindersCard userId={user.id} publicKey={keys.publicKey} />
            ) : null}
            <PreferencesCard
              haptics={profile?.haptics ?? true}
              showPaise={profile?.show_paise ?? false}
            />
          </div>
        }
        appLock={
          <AppLockCard
            enabled={lock.state !== "off"}
            length={lock.state === "off" ? 4 : lock.length}
            recentSignIn={lock.state !== "off" && lock.recent}
          />
        }
      />
    </PageShell>
  );
}
