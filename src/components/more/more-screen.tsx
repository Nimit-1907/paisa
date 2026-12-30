"use client";

import { User } from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { useDisplayName, useEmail } from "@/components/profile-provider";
import { LinkRow } from "@/components/shared/link-row";
import { Section } from "@/components/shared/section";
import { Card, ListCard } from "@/components/shared/surface";
import { initials } from "@/lib/initials";
import { MORE_GROUPS } from "@/lib/nav";

/**
 * More: every screen that is not on the bar, from the list the sidebar uses.
 *
 * It asks the server for nothing, so `MoreAtOnce` can draw it at the tap and
 * the page draws the same. There is no `loading.tsx`: a third copy would only
 * swap the rows once more under somebody's finger.
 */
export function MoreScreen({ children }: { children?: React.ReactNode }) {
  const name = useDisplayName();
  const email = useEmail();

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
          <p className="text-text-secondary truncate text-sm">{email}</p>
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

      {children}
    </PageShell>
  );
}
