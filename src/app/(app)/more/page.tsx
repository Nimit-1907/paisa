import type { Metadata } from "next";

import { User } from "@/components/icons";

import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { InstallButton } from "@/components/pwa/install-button";
import { LinkRow } from "@/components/shared/link-row";
import { Section } from "@/components/shared/section";
import { Card, ListCard } from "@/components/shared/surface";
import { initials } from "@/lib/initials";
import { MORE_GROUPS } from "@/lib/nav";
import { getProfile, getSessionUser } from "@/lib/profile";

export const metadata: Metadata = { title: "More" };

/** Every screen that is not on the bar, from the list the sidebar uses. */
export default async function MorePage() {
  const [profile, user] = await Promise.all([getProfile(), getSessionUser()]);

  const name = profile?.display_name ?? "";

  return (
    <PageShell>
      <PageHeader title="More" />

      <Card className="flex items-center gap-3 px-4 py-3">
        <span
          aria-hidden="true"
          className="bg-accent-soft text-accent flex size-12 shrink-0 items-center justify-center rounded-full font-semibold"
        >
          {initials(name) || <User className="size-5" />}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xl font-extrabold tracking-[-0.02em]">
            {name || "Your account"}
          </p>
          <p className="text-text-secondary truncate text-sm">{user?.email}</p>
        </div>
      </Card>

      {/* From lg the sidebar lists every one of these, so the page keeps
          only what the sidebar does not: who is signed in, and install. */}
      <div className="mt-2 space-y-2 lg:hidden">
        {MORE_GROUPS.map((group) => (
          <Section key={group.title} title={group.title}>
            <ListCard>
              {group.items.map((item) => (
                <li key={item.href}>
                  <LinkRow
                    href={item.href}
                    icon={item.icon}
                    title={item.label}
                    detail={item.description}
                  />
                </li>
              ))}
            </ListCard>
          </Section>
        ))}
      </div>

      {/* Theme and Sign out are in Settings alone. Install is here because
          it is about the app on this device, not the account. */}
      <div className="mt-4">
        <InstallButton />
      </div>
    </PageShell>
  );
}
