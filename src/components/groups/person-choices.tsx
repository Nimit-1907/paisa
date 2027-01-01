"use client";

import * as React from "react";

import { type MemberChoice, who } from "@/components/groups/types";
import { Initials } from "@/components/shared/initials";
import { cn } from "@/lib/utils";

/**
 * People to tap in and out, or one to pick: a name, and what it means for
 * them under it. Three in a row, so fifteen are all in sight at once.
 */
export function PersonChoices({
  label,
  members,
  on,
  onTap,
  detail,
  faces = true,
}: {
  label: string;
  members: MemberChoice[];
  on: ReadonlySet<string>;
  onTap: (id: string) => void;
  /** "₹600", "Out". */
  detail?: (member: MemberChoice) => string;
  /** Their letters over the name, where the screen is tall enough. */
  faces?: boolean;
}) {
  // Two rows with letters fit no phone: the keypad grows as the screen does.
  const oneRow = members.length <= 3;
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "grid gap-2 short:gap-1",
        members.length === 2 || members.length === 4
          ? "grid-cols-2"
          : "grid-cols-3",
      )}
    >
      {members.map((member) => {
        const active = on.has(member.id);
        return (
          <button
            key={member.id}
            type="button"
            aria-pressed={active}
            onClick={() => onTap(member.id)}
            className={cn(
              "pressable rounded-control flex min-h-12 min-w-0 flex-col items-center justify-center px-2 py-1 text-sm leading-5",
              active
                ? "chosen"
                : "bg-surface text-text-secondary hoverable:bg-surface-muted",
            )}
          >
            {faces && oneRow ? (
              <span className="short:hidden mb-1">
                <Initials name={member.name} />
              </span>
            ) : null}
            <span className="max-w-full truncate font-semibold">
              {who(member)}
            </span>
            {detail ? (
              <span className="max-w-full truncate tabular-nums">
                {detail(member)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
