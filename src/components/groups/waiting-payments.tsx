"use client";

import * as React from "react";

import { Check, MessageSquare, RefreshCw } from "@/components/icons";
import { type MemberChoice, dayOf, who } from "@/components/groups/types";
import { Amount } from "@/components/shared/amount";
import { Initials } from "@/components/shared/initials";
import { Section } from "@/components/shared/section";
import { ListCard } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import type { GroupSettlement } from "@/lib/queries/groups";

/** "Ben says they paid you", or whoever said it for them. */
function claim(
  payment: GroupSettlement,
  members: Map<string, MemberChoice>,
): string {
  const from = who(members.get(payment.fromMember));
  const to = members.get(payment.toMember);
  const whom = to?.isMe ? "you" : who(to);
  if (payment.addedBy === payment.fromMember) {
    return members.get(payment.fromMember)?.isMe
      ? `You say you paid ${whom}`
      : `${from} says they paid ${whom}`;
  }
  const by = payment.addedBy ? members.get(payment.addedBy) : undefined;
  if (!by) return `${from} paid ${whom}`;
  return `${who(by)} ${by.isMe ? "say" : "says"} ${from} paid ${whom}`;
}

/**
 * Payments nobody has confirmed yet, the ones you answer first. They are in
 * no balance until then. Between two other people they are only in the list
 * of bills: there is nothing for you to do about them.
 */
export function WaitingPayments({
  payments,
  members,
  busy,
  onAnswer,
  onAgain,
  onRemind,
  onOpen,
}: {
  payments: GroupSettlement[];
  members: Map<string, MemberChoice>;
  /** The one being saved, whose buttons wait. */
  busy: string | null;
  onAnswer: (payment: GroupSettlement, got: boolean) => void;
  onAgain: (payment: GroupSettlement) => void;
  onRemind: (payment: GroupSettlement) => void;
  onOpen: (payment: GroupSettlement) => void;
}) {
  const toAnswer = payments.filter(
    (payment) => payment.state === "waiting" && payment.canAnswer,
  );
  const sent = payments.filter(
    (payment) =>
      payment.mine &&
      (payment.state === "refused" ||
        (payment.state === "waiting" && !payment.canAnswer)),
  );
  if (toAnswer.length + sent.length === 0) return null;

  return (
    <Section title="Waiting to be confirmed">
      <ListCard>
        {toAnswer.map((payment) => {
          const words = claim(payment, members);
          return (
            <li key={payment.id} className="space-y-3 py-3">
              <div className="flex items-center gap-3">
                <Initials name={members.get(payment.fromMember)?.name ?? ""} />
                <p className="min-w-0 flex-1">
                  <span className="block leading-snug font-semibold">
                    {words}
                  </span>
                  <span className="text-text-secondary block text-sm">
                    <Amount value={BigInt(payment.amount)} /> on{" "}
                    {dayOf(payment.settledOn)}
                  </span>
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="touch"
                  className="flex-1"
                  disabled={busy === payment.id}
                  aria-label={`Not yet: ${words}`}
                  onClick={() => onAnswer(payment, false)}
                >
                  Not yet
                </Button>
                <Button
                  size="touch"
                  className="flex-1"
                  disabled={busy === payment.id}
                  aria-label={`Got it: ${words}`}
                  onClick={() => onAnswer(payment, true)}
                >
                  <Check className="size-4" aria-hidden="true" />
                  Got it
                </Button>
              </div>
            </li>
          );
        })}
        {sent.map((payment) => {
          const from = members.get(payment.fromMember);
          const to = who(members.get(payment.toMember));
          const asked = who(members.get(payment.askedOf));
          const refused = payment.state === "refused";
          return (
            <li key={payment.id} className="flex min-h-16 items-center gap-3">
              <button
                type="button"
                onClick={() => onOpen(payment)}
                className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 text-left"
              >
                <Initials name={to} />
                <span className="min-w-0 flex-1">
                  <span className="block leading-snug font-semibold">
                    {refused
                      ? `${to} has not got it yet`
                      : `Waiting for ${asked}`}
                  </span>
                  <span className="text-text-secondary block text-sm">
                    <Amount value={BigInt(payment.amount)} />
                    {from?.isMe ? "" : ` from ${who(from)}`}
                    {asked === to ? "" : ` to ${to}`}
                    {` on ${dayOf(payment.settledOn)}`}
                  </span>
                </span>
              </button>
              {refused ? (
                <Button
                  variant="outline"
                  size="touch"
                  disabled={busy === payment.id}
                  aria-label={`Ask again: ${asked}`}
                  onClick={() => onAgain(payment)}
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Ask again
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="touch"
                  aria-label={`Remind ${asked}`}
                  onClick={() => onRemind(payment)}
                >
                  <MessageSquare className="size-4" aria-hidden="true" />
                  Remind
                </Button>
              )}
            </li>
          );
        })}
      </ListCard>
    </Section>
  );
}
