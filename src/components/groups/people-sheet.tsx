"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { Check, Loader2, Pencil, Plus, Trash2, X } from "@/components/icons";
import { toast } from "@/lib/toast";

import { addMember, removeMember, renameMember } from "@/actions/groups";
import {
  ResponsiveSheet,
  SheetBody,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { GroupMember } from "@/lib/queries/groups";

/**
 * Who is in the group. A name can be added, renamed by anyone, or removed
 * while nothing in the group mentions it. Somebody who joined with the link
 * changes their own name, and leaves by themselves.
 */
export function PeopleSheet({
  open,
  onOpenChange,
  groupId,
  members,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  members: GroupMember[];
}) {
  const router = useRouter();
  const [typed, setTyped] = React.useState("");
  const [editing, setEditing] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);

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

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="People"
      description="Everyone the bills are split between."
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
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="size-4" aria-hidden="true" />
            )}
            Add
          </Button>
        </form>

        <ul className="divide-hairline divide-y">
          {members.map((member) => {
            const canRename = !member.joined || member.isMe;
            const canRemove = !member.joined;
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
                    onClick={() =>
                      void run(
                        member.id,
                        () => removeMember({ memberId: member.id, groupId }),
                        `${member.name} removed`,
                      )
                    }
                  >
                    {busy === member.id ? (
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Trash2 className="size-4" aria-hidden="true" />
                    )}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </SheetBody>
    </ResponsiveSheet>
  );
}
