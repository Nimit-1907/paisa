"use client";

import * as React from "react";

import {
  ChevronRight,
  type Icon,
  LogOut,
  Pencil,
  Trash2,
  Users,
} from "@/components/icons";
import { InviteCard } from "@/components/groups/invite-card";
import {
  ResponsiveSheet,
  SheetBody,
} from "@/components/shared/responsive-sheet";
import type { GroupDetail } from "@/lib/queries/groups";
import { cn } from "@/lib/utils";

export type MoreChoice = "people" | "rename" | "leave" | "delete";

/** What is used once in a while, behind the header's one button. */
export function MoreSheet({
  open,
  onOpenChange,
  group,
  onChoose,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: GroupDetail;
  onChoose: (choice: MoreChoice) => void;
}) {
  // Somebody has to be left who can open it.
  const canLeave = group.members.some(
    (member) => member.joined && !member.isMe,
  );
  const rows: {
    choice: MoreChoice;
    icon: Icon;
    title: string;
    detail: string;
    red?: boolean;
  }[] = [
    {
      choice: "people",
      icon: Users,
      title: "People",
      detail: "Add, rename or remove somebody",
    },
    ...(group.isOwner
      ? [
          {
            choice: "rename" as const,
            icon: Pencil,
            title: "Rename",
            detail: "Everyone sees the new name",
          },
        ]
      : []),
    ...(canLeave
      ? [
          {
            choice: "leave" as const,
            icon: LogOut,
            title: "Leave",
            detail: "Your name and your share stay",
            red: true,
          },
        ]
      : []),
    ...(group.isOwner
      ? [
          {
            choice: "delete" as const,
            icon: Trash2,
            title: "Delete",
            detail: "Its bills go for everyone",
            red: true,
          },
        ]
      : []),
  ];

  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={group.name}>
      <SheetBody>
        <ul className="divide-hairline divide-y">
          {rows.map(({ choice, icon: RowIcon, title, detail, red }) => (
            <li key={choice}>
              <button
                type="button"
                onClick={() => onChoose(choice)}
                className="flex min-h-16 w-full items-center gap-3 py-2 text-left"
              >
                <span
                  className={cn(
                    "bg-surface-muted rounded-control flex size-10 shrink-0 items-center justify-center",
                    red && "text-expense",
                  )}
                >
                  <RowIcon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn("block font-semibold", red && "text-expense")}
                  >
                    {title}
                  </span>
                  <span className="text-text-secondary block text-sm">
                    {detail}
                  </span>
                </span>
                <ChevronRight
                  className="text-text-secondary size-4 shrink-0"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
        <InviteCard
          groupId={group.id}
          groupName={group.name}
          token={group.inviteToken}
          canRenew={group.isOwner}
        />
      </SheetBody>
    </ResponsiveSheet>
  );
}
