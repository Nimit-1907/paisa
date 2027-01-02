"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { Card } from "@/components/shared/surface";
import { Check } from "@/components/icons";
import { toast } from "@/lib/toast";

import { joinGroup } from "@/actions/groups";
import { FormRow } from "@/components/ui/form-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { FormError } from "@/components/ui/form-error";
import type { GroupInvite } from "@/lib/queries/groups";
import { cn } from "@/lib/utils";

/**
 * The invite link's screen: the group, who is in it, and a choice. If
 * somebody added you by name already, take that name and the bills that
 * mention it are yours; otherwise join under your own.
 */
export function JoinGroup({
  token,
  invite,
  myName,
}: {
  token: string;
  invite: GroupInvite;
  myName: string;
}) {
  const router = useRouter();
  const open = invite.members.filter((member) => member.open);
  const [claim, setClaim] = React.useState<string | null>(null);
  const [name, setName] = React.useState(myName);
  const [joining, setJoining] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function join() {
    setJoining(true);
    setError(null);
    try {
      const result = await joinGroup(
        claim ? { token, memberId: claim } : { token, name },
      );
      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(`You are in ${invite.name}`);
      router.push(`/groups/${result.data.groupId}`);
    } catch {
      const message = "Could not join. Check your connection.";
      setError(message);
      toast.error(message);
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card as="section" className="space-y-2 p-4">
        <h2 className="text-lg font-semibold">{invite.name}</h2>
        <p className="text-text-secondary text-sm">
          {invite.members.map((member) => member.name).join(", ")}
        </p>
      </Card>

      {open.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">
            Are you one of these?
          </legend>
          <p className="text-text-secondary text-sm">
            Somebody added these names before they joined. Take yours and its
            bills come with it.
          </p>
          <div className="flex flex-wrap gap-2">
            {open.map((member) => (
              <button
                key={member.id}
                type="button"
                aria-pressed={claim === member.id}
                onClick={() => setClaim(claim === member.id ? null : member.id)}
                className={cn(
                  "rounded-segment flex h-11 items-center gap-2 px-3 text-sm font-semibold",
                  claim === member.id
                    ? "chosen"
                    : "bg-surface-muted text-text hoverable:bg-hairline",
                )}
              >
                {claim === member.id ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : null}
                {member.name}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      {claim ? null : (
        <FormRow id="join-name" label="Your name in the group" required>
          {(props) => (
            <Input
              {...props}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={40}
              autoComplete="off"
            />
          )}
        </FormRow>
      )}

      <FormError>{error}</FormError>

      <Button
        size="touch"
        className="w-full"
        disabled={joining || (!claim && !name.trim())}
        onClick={() => void join()}
      >
        {joining ? <Spinner /> : null}
        {claim
          ? `Join as ${open.find((member) => member.id === claim)?.name ?? "them"}`
          : `Join ${invite.name}`}
      </Button>
    </div>
  );
}
