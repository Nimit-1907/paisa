"use client";

import * as React from "react";

import { ChevronRight, Users } from "@/components/icons";
import { useFormatMoney, useHaptic } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { type BarGrab, useBarSlide } from "@/components/shared/bar-strip";
import { size } from "@/components/groups/types";
import type { GroupMember } from "@/lib/queries/groups";
import { apart } from "@/lib/initials";
import { cn } from "@/lib/utils";

/** The height of the longest bar, and the least one that can be seen. */
const TALL = 52;
const LEAST = 4;
/** Whole names fit under this many bars at 360px. */
const NAMED = 5;

/** Most to get back first, most to pay last. */
export function byBalance(members: GroupMember[]): GroupMember[] {
  return [...members].sort((a, b) => {
    const [x, y] = [BigInt(a.net), BigInt(b.net)];
    return x === y ? a.name.localeCompare(b.name) : x > y ? -1 : 1;
  });
}

/**
 * Who gets back and who owes, a bar a person: up for one, down for the
 * other. The same size for three people or fifteen. Tapped or slid along
 * like the day bars, and one slider rather than fifteen buttons, because
 * with fifteen a bar is twenty pixels wide. The line under it says whose it
 * is, and opens how it adds up; on your own bar it opens everyone.
 */
export function BalanceChart({
  members,
  onEveryone,
  onPerson,
}: {
  members: GroupMember[];
  onEveryone: () => void;
  onPerson: (member: GroupMember) => void;
}) {
  const format = useFormatMoney();
  const tap = useHaptic();
  const people = byBalance(members);
  const mine = people.findIndex((member) => member.isMe);
  // By person, not by place: a new bill can reorder them.
  const [pickedId, setPicked] = React.useState<string | null>(null);
  const picked = people.findIndex((member) => member.id === pickedId);
  const at = picked >= 0 ? picked : Math.max(0, mine);
  const person = people[at]!;

  const nets = people.map((member) => BigInt(member.net));
  const most = nets.reduce(
    (top, net) => (size(net) > top ? size(net) : top),
    1n,
  );
  const tall = (net: bigint) =>
    net === 0n
      ? 0
      : Math.max(LEAST, Number((size(net) * BigInt(TALL * 100)) / most) / 100);
  const up = Math.max(0, ...nets.filter((net) => net > 0n).map(tall));
  const down = Math.max(0, ...nets.filter((net) => net < 0n).map(tall));
  // Yours is "You", so nobody has to be told apart from it.
  const letters = apart(
    people.map((member) => (member.isMe ? "" : member.name)),
  );

  const grab = React.useRef<BarGrab>(null);
  const bars = React.useRef<HTMLDivElement>(null);
  function go(next: number) {
    const index = Math.max(0, Math.min(people.length - 1, next));
    if (index === at) return;
    if (grab.current?.on) tap(8);
    setPicked(people[index]!.id);
  }
  const slide = useBarSlide({ grab, bars, count: people.length, onAt: go });

  const net = nets[at]!;
  const name = person.isMe ? "You" : person.name;
  const verb = person.isMe
    ? net > 0n
      ? "get back"
      : net < 0n
        ? "owe"
        : "are square"
    : net > 0n
      ? "gets back"
      : net < 0n
        ? "owes"
        : "is square";
  const gets = nets.filter((each) => each > 0n).length;
  const owes = nets.filter((each) => each < 0n).length;

  return (
    <>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Balance of each person"
        aria-valuemin={1}
        aria-valuemax={people.length}
        aria-valuenow={at + 1}
        aria-valuetext={`${name} ${verb}${net === 0n ? "" : ` ${format(size(net))}`}`}
        className="rounded-control -mx-1 mt-3 cursor-pointer touch-pan-y select-none"
        onKeyDown={(event) => {
          const next = {
            ArrowLeft: at - 1,
            ArrowDown: at - 1,
            ArrowRight: at + 1,
            ArrowUp: at + 1,
            Home: 0,
            End: people.length - 1,
          }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          go(next);
        }}
        {...slide}
      >
        <div ref={bars} aria-hidden="true" className="flex">
          {people.map((member, index) => (
            <div
              key={member.id}
              className={cn(
                "rounded-control min-w-0 flex-1 px-1 pt-2 pb-1 transition-colors motion-reduce:transition-none",
                index === at && "bg-accent-soft",
              )}
            >
              <div
                className="flex items-end justify-center"
                style={{ height: up }}
              >
                <Bar height={nets[index]! > 0n ? tall(nets[index]!) : 0} up />
              </div>
              <div
                className="mt-0.5 flex items-start justify-center"
                style={{ height: down }}
              >
                <Bar height={nets[index]! < 0n ? tall(nets[index]!) : 0} />
              </div>
              <div
                className={cn(
                  "-mx-1 mt-1 text-center text-xs font-medium",
                  people.length <= NAMED
                    ? "truncate"
                    : "tracking-[-0.04em] whitespace-nowrap",
                  index === at ? "text-accent" : "text-text-secondary",
                )}
              >
                {member.isMe
                  ? "You"
                  : people.length <= NAMED
                    ? member.name
                    : letters[index]}
              </div>
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => (person.isMe ? onEveryone() : onPerson(person))}
        className="border-hairline mt-2 -mb-1 flex min-h-12 w-full items-center gap-3 border-t text-left"
      >
        {person.isMe ? (
          <>
            <Users className="size-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 font-semibold">
              All {people.length} people
            </span>
            <span className="text-text-secondary text-sm">
              {gets} up, {owes} {owes === 1 ? "owes" : "owe"}
            </span>
          </>
        ) : (
          <>
            <span className="min-w-0 flex-1 truncate font-semibold">
              {name} {verb}
            </span>
            {net === 0n ? null : (
              <span
                className={cn(
                  "font-semibold",
                  net > 0n ? "text-income" : "text-expense",
                )}
              >
                <Amount value={size(net)} />
              </span>
            )}
          </>
        )}
        <ChevronRight
          className="text-text-secondary size-4 shrink-0"
          aria-hidden="true"
        />
      </button>
    </>
  );
}

function Bar({ height, up = false }: { height: number; up?: boolean }) {
  return (
    <span
      className={cn(
        "w-full max-w-7 transition-[height] duration-300 motion-reduce:transition-none",
        up ? "bg-income rounded-t-[6px]" : "bg-expense rounded-b-[6px]",
      )}
      style={{ height }}
    />
  );
}
