"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { Copy, Loader2, RefreshCw, Share } from "@/components/icons";
import { toast } from "@/lib/toast";

import { renewInvite } from "@/actions/groups";
import { Section } from "@/components/shared/section";
import { Card } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";

/**
 * The invite link. Nothing is emailed: you send it however you talk to
 * these people. Whoever opens it signs in and joins, as one of the names
 * nobody has taken yet or as themselves. The person who made the group can
 * replace it, and the old one stops working.
 */
export function InviteCard({
  groupId,
  groupName,
  token,
  canRenew,
}: {
  groupId: string;
  groupName: string;
  token: string;
  canRenew: boolean;
}) {
  const router = useRouter();
  const [renewing, setRenewing] = React.useState(false);
  const [canShare, setCanShare] = React.useState(false);

  React.useEffect(() => {
    setCanShare(typeof navigator.share === "function");
  }, []);

  const link = () => `${window.location.origin}/groups/join/${token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy. Long-press the link to copy it instead.");
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: groupName,
        text: `Join ${groupName} on Paisa to split the bills`,
        url: link(),
      });
    } catch (thrown) {
      // Closing the share sheet is not a failure.
      if (thrown instanceof DOMException && thrown.name === "AbortError")
        return;
      void copy();
    }
  }

  async function renew() {
    setRenewing(true);
    try {
      const result = await renewInvite({ groupId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("New link made. The old one no longer works.");
      router.refresh();
    } catch {
      toast.error("Could not make a new link. Check your connection.");
    } finally {
      setRenewing(false);
    }
  }

  return (
    <Section title="Invite with a link">
      <Card className="space-y-3 p-4">
        <p className="text-text-secondary text-sm">
          Whoever opens it signs in and joins. They can take one of the names
          here, so the bills already added are theirs.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="touch"
            className="flex-1"
            onClick={() => void copy()}
          >
            <Copy className="size-4" aria-hidden="true" />
            Copy link
          </Button>
          {canShare ? (
            <Button
              variant="secondary"
              size="touch"
              className="flex-1"
              onClick={() => void share()}
            >
              <Share className="size-4" aria-hidden="true" />
              Share
            </Button>
          ) : null}
          {canRenew ? (
            <Button
              variant="ghost"
              size="touch"
              onClick={() => void renew()}
              disabled={renewing}
            >
              {renewing ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4" aria-hidden="true" />
              )}
              New link
            </Button>
          ) : null}
        </div>
      </Card>
    </Section>
  );
}
