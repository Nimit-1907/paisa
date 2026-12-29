"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { Check, Loader2 } from "@/components/icons";
import { toast } from "sonner";

import { joinGroup } from "@/actions/groups";
import { FormRow } from "@/components/ui/form-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
      <section className="bg-surface rounded-card space-y-2 p-4">
        <h2 className="text-lg font-semibold">{invite.name}</h2>
        <p className="text-text-secondary text-sm">
          {invite.members.map((member) => member.name).join(", ")}
        </p>
      </section>

      {open.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">
            Are you one of these?
          </legend>
          <p className="text-text-secondary text-sm">
            Somebody added these names before they joined. Take yours and its
            bills come with it.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {open.map((member) => (
              <button
                key={member.id}
                type="button"
                aria-pressed={claim === member.id}
                onClick={() => setClaim(claim === member.id ? null : member.id)}
                className={cn(
                  "rounded-segment flex h-11 items-center gap-1.5 px-3.5 text-sm font-semibold",
                  claim === member.id
                    ? "bg-accent text-on-accent"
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

      {error ? (
        <p role="alert" className="text-expense text-sm">
          {error}
        </p>
      ) : null}

      <Button
        size="touch"
        className="w-full"
        disabled={joining || (!claim && !name.trim())}
        onClick={() => void join()}
      >
        {joining ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : null}
        {claim
          ? `Join as ${open.find((member) => member.id === claim)?.name ?? "them"}`
          : `Join ${invite.name}`}
      </Button>
    </div>
  );
}
