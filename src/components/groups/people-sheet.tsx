"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "@/components/icons";
import { toast } from "@/lib/toast";

import {
  addMember,
  removeMember,
  renameMember,
  setUpiId,
} from "@/actions/groups";
import {
  ResponsiveSheet,
  SheetBody,
} from "@/components/shared/responsive-sheet";
import { useLast } from "@/components/groups/use-last";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { GroupMember } from "@/lib/queries/groups";

/**
 * Who is in the group. A name can be added, edited by anyone, or removed
 * while nothing in the group mentions it. Somebody who joined with the link
 * changes their own name; they leave, or whoever looks after the group
 * removes them, and then they are a name only.
 */
export function PeopleSheet({
  open,
  onOpenChange,
  groupId,
  members,
  isOwner,
  takesUpi,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  members: GroupMember[];
  /** You look after the group. */
  isOwner: boolean;
  /** The group is in rupees, so a UPI ID is of use. */
  takesUpi: boolean;
}) {
  const router = useRouter();
  const [typed, setTyped] = React.useState("");
  const [editing, setEditing] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [upi, setUpi] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState<GroupMember | null>(null);
  const asked = useLast(removing);

  React.useEffect(() => {
    if (!open) return;
    setTyped("");
    setEditing(null);
  }, [open]);

  async function run(
    key: string,
    task: () => Promise<{ ok: boolean; error?: string }>,
    done: string,
  ) {
    setBusy(key);
    try {
      const result = await task();
      if (!result.ok) {
        toast.error(result.error ?? "Could not save that.");
        return false;
      }
      toast.success(done);
      router.refresh();
      return true;
    } catch {
      toast.error("Could not save that. Check your connection.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  /** Only what changed is saved, the name first. */
  async function change(member: GroupMember) {
    const name = draft.trim();
    const upiId = upi.trim();
    const saved = await run(
      member.id,
      async () => {
        if (name !== member.name) {
          const named = await renameMember({
            memberId: member.id,
            name,
            groupId,
          });
          if (!named.ok) return named;
        }
        return upiId === (member.upiId ?? "")
          ? { ok: true }
          : setUpiId({ memberId: member.id, upiId, groupId });
      },
      `${name} saved`,
    );
    if (saved) setEditing(null);
  }

  const remove = (member: GroupMember) =>
    run(
      member.id,
      () => removeMember({ memberId: member.id, groupId }),
      `${member.name} removed`,
    );

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="People"
      description="Everyone the bills are split between"
    >
      <SheetBody>
        <form
          className="flex gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const name = typed.trim();
            if (!name) return;
            if (
              await run(
                "add",
                () => addMember({ groupId, name }),
                `${name} added`,
              )
            ) {
              setTyped("");
            }
          }}
        >
          <Input
            aria-label="Add a person"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Add a name"
            autoComplete="off"
            maxLength={40}
          />
          <Button
            type="submit"
            variant="outline"
            size="touch"
            disabled={!typed.trim() || busy !== null}
          >
            {busy === "add" ? (
              <Spinner />
            ) : (
              <Plus className="size-4" aria-hidden="true" />
            )}
            Add
          </Button>
        </form>

        <ul className="divide-hairline divide-y">
          {members.map((member) => {
            const canRename = !member.joined || member.isMe;
            const canRemove = !member.joined || (isOwner && !member.isMe);
            if (editing === member.id) {
              return (
                <li key={member.id}>
                  <form
                    className="space-y-3 py-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (draft.trim()) void change(member);
                    }}
                  >
                    <FormRow id="member-name" label="Name" required>
                      {(props) => (
                        <Input
                          {...props}
                          value={draft}
                          onChange={(event) => setDraft(event.target.value)}
                          autoComplete="off"
                          maxLength={40}
                        />
                      )}
                    </FormRow>
                    {takesUpi ? (
                      <FormRow
                        id="member-upi"
                        label="UPI ID"
                        hint="Everyone in the group can see it"
                      >
                        {(props) => (
                          <Input
                            {...props}
                            value={upi}
                            onChange={(event) => setUpi(event.target.value)}
                            placeholder="name@bank"
                            inputMode="email"
                            autoCapitalize="none"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={129}
                          />
                        )}
                      </FormRow>
                    ) : null}
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="touch"
                        className="flex-1"
                        onClick={() => setEditing(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        size="touch"
                        className="flex-1"
                        disabled={!draft.trim() || busy !== null}
                      >
                        {busy === member.id ? <Spinner /> : null}
                        Save
                      </Button>
                    </div>
                  </form>
                </li>
              );
            }
            return (
              <li
                key={member.id}
                className="flex min-h-14 items-center gap-2 py-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {member.name}
                    {member.isMe ? " (you)" : ""}
                  </span>
                  <span className="text-text-secondary block text-sm">
                    {member.joined ? "Uses Paisa" : "A name only"}
                    {takesUpi && member.upiId ? (
                      <span className="block break-all">{member.upiId}</span>
                    ) : null}
                  </span>
                </span>
                {canRename ? (
                  <Button
                    variant="ghost"
                    size="icon-touch"
                    aria-label={`Edit ${member.name}`}
                    onClick={() => {
                      setDraft(member.name);
                      setUpi(member.upiId ?? "");
                      setEditing(member.id);
                    }}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </Button>
                ) : null}
                {canRemove ? (
                  <Button
                    variant="ghost"
                    size="icon-touch"
                    aria-label={`Remove ${member.name}`}
                    disabled={busy !== null}
                    // A name comes back by typing it; a person needs the link.
                    onClick={() =>
                      member.joined ? setRemoving(member) : void remove(member)
                    }
                  >
                    {busy === member.id ? (
                      <Spinner />
                    ) : (
                      <Trash2 className="size-4" aria-hidden="true" />
                    )}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
        <ConfirmDialog
          open={removing !== null}
          onOpenChange={(next) => {
            if (!next) setRemoving(null);
          }}
          title={`Remove ${asked?.name ?? "them"}?`}
          description="They stop seeing the group and the invite link changes. Their name, their share and what they owe stay."
          confirmLabel="Remove"
          pending={busy !== null}
          onConfirm={async () => {
            if (removing && (await remove(removing))) setRemoving(null);
          }}
        />
      </SheetBody>
    </ResponsiveSheet>
  );
}
