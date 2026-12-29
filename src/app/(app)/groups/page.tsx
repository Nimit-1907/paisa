import type { Metadata } from "next";

import { GroupsScreen } from "@/components/groups/groups-screen";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { getProfile } from "@/lib/profile";
import { getGroups } from "@/lib/queries/groups";

export const metadata: Metadata = { title: "Groups" };

export default async function GroupsPage() {
  const [groups, profile] = await Promise.all([getGroups(), getProfile()]);

  return (
    <PageShell>
      <PageHeader title="Groups" description="Split bills and settle up" />
      <GroupsScreen groups={groups} myName={profile?.display_name ?? ""} />
    </PageShell>
  );
}
