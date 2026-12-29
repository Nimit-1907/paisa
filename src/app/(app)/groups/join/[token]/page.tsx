import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { JoinGroup } from "@/components/groups/join-group";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { UsersGroup } from "@/components/icons";
import { getProfile } from "@/lib/profile";
import { getGroupInvite } from "@/lib/queries/groups";

export const metadata: Metadata = { title: "Join a group" };

/**
 * Where an invite link lands. Signing in comes first (middleware sends a
 * visitor to log in and back here), then the choice of name.
 */
export default async function JoinGroupPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [invite, profile] = await Promise.all([
    getGroupInvite(token),
    getProfile(),
  ]);

  if (invite?.alreadyMember) redirect(`/groups/${invite.groupId}`);

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/groups", label: "Groups" }}
        title="Join a group"
        description="Split its bills with the people in it"
      />
      {invite ? (
        <JoinGroup
          token={token}
          invite={invite}
          myName={profile?.display_name ?? ""}
        />
      ) : (
        <EmptyState
          icon={UsersGroup}
          title="This link no longer works"
          description="It may have been replaced with a new one. Ask whoever sent it for the current link."
        />
      )}
    </PageShell>
  );
}
