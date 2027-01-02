"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { Check, Pencil, Plus, Trash2, X } from "@/components/icons";
import { toast } from "@/lib/toast";

import { addMember, removeMember, renameMember } from "@/actions/groups";
import {
  ResponsiveSheet,
  SheetBody,
} from "@/components/shared/responsive-sheet";
import { useLast } from "@/components/groups/use-last";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { GroupMember } from "@/lib/queries/groups";

/**
 * Who is in the group. A name can be added, renamed by anyone, or removed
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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  members: GroupMember[];
  /** You look after the group. */
  isOwner: boolean;
}) {
  const router = useRouter();
  const [typed, setTyped] = React.useState("");
  const [editing, setEditing] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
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
                    className="flex min-h-14 items-center gap-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const name = draft.trim();
                      if (!name) return;
                      if (
                        await run(
                          member.id,
                          () =>
                            renameMember({
                              memberId: member.id,
                              name,
                              groupId,
                            }),
                          "Name changed",
                        )
                      ) {
                        setEditing(null);
                      }
                    }}
                  >
                    <Input
                      aria-label={`New name for ${member.name}`}
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      maxLength={40}
                    />
                    <Button
                      type="submit"
                      size="icon-touch"
                      aria-label="Save the name"
                      disabled={!draft.trim() || busy !== null}
                    >
                      <Check className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-touch"
                      aria-label="Keep the name"
                      onClick={() => setEditing(null)}
                    >
                      <X className="size-4" aria-hidden="true" />
                    </Button>
                  </form>
                </li>
              );
            }
            return (
              <li key={member.id} className="flex min-h-14 items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {member.name}
                    {member.isMe ? " (you)" : ""}
                  </span>
                  <span className="text-text-secondary block text-sm">
                    {member.joined ? "Uses Paisa" : "A name only"}
                  </span>
                </span>
                {canRename ? (
                  <Button
                    variant="ghost"
                    size="icon-touch"
                    aria-label={`Rename ${member.name}`}
                    onClick={() => {
                      setDraft(member.name);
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
