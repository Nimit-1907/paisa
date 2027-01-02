"use client";

import * as React from "react";

import { ChevronRight } from "@/components/icons";
import { byBalance } from "@/components/groups/balance-chart";
import {
  dayOf,
  isMine,
  type MemberChoice,
  paymentWords,
  size,
} from "@/components/groups/types";
import { useLast } from "@/components/groups/use-last";
import { Amount } from "@/components/shared/amount";
import { Fact } from "@/components/shared/facts";
import { Initials } from "@/components/shared/initials";
import { ListRow } from "@/components/shared/list-row";
import {
  ResponsiveSheet,
  SheetBody,
} from "@/components/shared/responsive-sheet";
import { Section } from "@/components/shared/section";
import type { GroupDetail, GroupMember } from "@/lib/queries/groups";
import type { Payment } from "@/lib/split";

/** How one person's balance is made, from the group's bills and payments. */
function sumsOf(group: GroupDetail, memberId: string) {
  const add = (amounts: string[]) =>
    amounts.reduce((sum, amount) => sum + BigInt(amount), 0n);
  const bills = group.bills.flatMap((bill) => {
    const share = bill.shares.find((each) => each.memberId === memberId);
    return share && BigInt(share.amount) > 0n
      ? [{ bill, share: BigInt(share.amount) }]
      : [];
  });
  // One that nobody has confirmed is in no balance, so it is in no sum.
  const payments = group.settlements.filter(
    (payment) => payment.state === "confirmed",
  );
  return {
    bills,
    paid: add(
      group.bills
        .filter((bill) => bill.paidBy === memberId)
        .map((bill) => bill.amount),
    ),
    share: bills.reduce((sum, { share }) => sum + share, 0n),
    sent: add(
      payments
        .filter((payment) => payment.fromMember === memberId)
        .map((payment) => payment.amount),
    ),
    got: add(
      payments
        .filter((payment) => payment.toMember === memberId)
        .map((payment) => payment.amount),
    ),
  };
}

/** Everyone and where they stand, most to get back first. */
export function EveryoneSheet({
  open,
  onOpenChange,
  group,
  onPerson,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: GroupDetail;
  onPerson: (member: GroupMember) => void;
}) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Everyone"
      description={`${group.members.length} people in ${group.name}`}
    >
      <SheetBody>
        <ul className="divide-hairline divide-y">
          {byBalance(group.members).map((member) => {
            const net = BigInt(member.net);
            return (
              <li key={member.id}>
                <ListRow
                  onClick={() => onPerson(member)}
                  leading={<Initials name={member.name} />}
                  title={member.isMe ? "You" : member.name}
                  subtitle={
                    <>
                      Share <Amount value={sumsOf(group, member.id).share} />
                    </>
                  }
                  trailing={
                    net === 0n ? null : (
                      <span
                        className={net > 0n ? "text-income" : "text-expense"}
                      >
                        <Amount value={size(net)} />
                      </span>
                    )
                  }
                  trailingMeta={
                    net === 0n
                      ? "All square"
                      : `${net > 0n ? "Get" : "Owe"}${member.isMe ? "" : "s"}${net > 0n ? " back" : ""}`
                  }
                />
              </li>
            );
          })}
        </ul>
      </SheetBody>
    </ResponsiveSheet>
  );
}

/** One person's balance, taken apart: nobody has to trust a figure. */
export function PersonSheet({
  open,
  onOpenChange,
  member,
  group,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: GroupMember | null;
  group: GroupDetail;
}) {
  const shown = useLast(member);
  const sums = shown ? sumsOf(group, shown.id) : null;
  const net = BigInt(shown?.net ?? "0");
  const mine = shown?.isMe ?? false;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={mine ? "You" : (shown?.name ?? "")}
      description={
        net === 0n
          ? "All square"
          : net > 0n
            ? mine
              ? "How what you get back adds up"
              : "How what they get back adds up"
            : mine
              ? "How what you owe adds up"
              : "How what they owe adds up"
      }
    >
      <SheetBody>
        {sums ? (
          <>
            <dl className="divide-hairline divide-y">
              <Fact label="Paid for bills">
                <Amount value={sums.paid} />
              </Fact>
              <Fact
                label={mine ? "Your share of bills" : "Their share of bills"}
              >
                <Amount value={-sums.share} />
              </Fact>
              {sums.sent > 0n ? (
                <Fact label="Paid to others">
                  <Amount value={sums.sent} />
                </Fact>
              ) : null}
              {sums.got > 0n ? (
                <Fact label="Got from others">
                  <Amount value={-sums.got} />
                </Fact>
              ) : null}
              <Fact
                label={
                  net > 0n
                    ? mine
                      ? "You get back"
                      : "Gets back"
                    : net < 0n
                      ? mine
                        ? "You owe"
                        : "Owes"
                      : "All square"
                }
              >
                <span
                  className={
                    net > 0n ? "text-income" : net < 0n ? "text-expense" : ""
                  }
                >
                  <Amount value={size(net)} />
                </span>
              </Fact>
            </dl>
            {sums.bills.length > 0 ? (
              <Section
                title={mine ? "Your bills" : "Their bills"}
                count={sums.bills.length}
              >
                <ul className="divide-hairline divide-y">
                  {sums.bills.map(({ bill, share }) => (
                    <li
                      key={bill.id}
                      className="flex min-h-12 items-center justify-between gap-3 py-2"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">
                          {bill.note}
                        </span>
                        <span className="text-text-secondary block text-sm">
                          {dayOf(bill.spentOn)}
                        </span>
                      </span>
                      <span className="font-semibold">
                        <Amount value={share} />
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}
          </>
        ) : null}
      </SheetBody>
    </ResponsiveSheet>
  );
}

/** Every payment that would square the group: yours, then the others'. */
export function PaymentsSheet({
  open,
  onOpenChange,
  payments,
  members,
  myMemberId,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payments: Payment[];
  members: Map<string, MemberChoice>;
  myMemberId: string;
  onPick: (payment: Payment) => void;
}) {
  const mine = (payment: Payment) => isMine(payment, myMemberId);
  const parts = [
    { title: "With you", rows: payments.filter(mine) },
    {
      title: "Between the others",
      rows: payments.filter((payment) => !mine(payment)),
    },
  ].filter((part) => part.rows.length > 0);

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Settle up"
      description={`${payments.length} payments square all ${members.size} people`}
    >
      <SheetBody>
        {parts.map((part) => (
          <Section key={part.title} title={part.title} count={part.rows.length}>
            <ul className="divide-hairline divide-y">
              {part.rows.map((payment) => {
                const from = members.get(payment.fromId);
                const to = members.get(payment.toId);
                const words = paymentWords(from, to);
                return (
                  <li key={`${payment.fromId}-${payment.toId}`}>
                    <button
                      type="button"
                      onClick={() => onPick(payment)}
                      className="flex min-h-14 w-full items-center gap-3 text-left"
                    >
                      <Initials
                        name={(from?.isMe ? to?.name : from?.name) ?? ""}
                      />
                      <span className="min-w-0 flex-1 truncate font-semibold">
                        {words}
                      </span>
                      <span className="font-semibold">
                        <Amount value={payment.amount} />
                      </span>
                      <ChevronRight
                        className="text-text-secondary size-4 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Section>
        ))}
      </SheetBody>
    </ResponsiveSheet>
  );
}
