"use client";

import * as React from "react";

import { willLeave } from "@/lib/leaving";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronRight,
  HandCoins,
  MessageSquare,
  Pencil,
  Plus,
  Receipt,
  Trash2,
} from "@/components/icons";
import { toast } from "@/lib/toast";

import {
  answerPayment,
  askPaymentAgain,
  deleteBill,
  deleteGroup,
  deleteSettlement,
  leaveGroup,
  renameGroup,
  takePaymentOut,
} from "@/actions/groups";
import { onResumeBill } from "@/components/groups/bill-form";
import { BalanceChart } from "@/components/groups/balance-chart";
import type { MoreChoice } from "@/components/groups/more-sheet";
import type { Reminder } from "@/components/groups/remind-sheet";
import type { SettlePreset } from "@/components/groups/settle-sheet";
import {
  type MemberChoice,
  type Posting,
  dayOf,
  isMine,
  paymentWords,
  size,
  who,
} from "@/components/groups/types";
import { useLast } from "@/components/groups/use-last";
import { WaitingPayments } from "@/components/groups/waiting-payments";
import { useCurrency, useFormatMoney } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Fact } from "@/components/shared/facts";
import { Fold } from "@/components/shared/fold";
import { EmptyState } from "@/components/shared/empty-state";
import { FaceStack } from "@/components/shared/face-stack";
import { FoldRow } from "@/components/shared/fold-row";
import { HeroStat } from "@/components/shared/hero-stat";
import { ListRow, type RowAction } from "@/components/shared/list-row";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
  SheetActions,
} from "@/components/shared/responsive-sheet";
import { HeadingButton } from "@/components/shared/heading-button";
import { Initials } from "@/components/shared/initials";
import { Section } from "@/components/shared/section";
import { Card, ListCard } from "@/components/shared/surface";
import { DayCard, MonthHeading } from "@/components/shared/day-card";
import { DrawnCheck } from "@/components/shared/drawn-check";
import { Tile } from "@/components/shared/tile";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { fromMinor } from "@/lib/money";
import type {
  GroupBill,
  GroupDetail,
  GroupMember,
  GroupSettlement,
} from "@/lib/queries/groups";
import { type Payment, netsOnceArrived, suggestPayments } from "@/lib/split";
import { lazySheet } from "@/components/shared/lazy-sheet";

const BillSheet = lazySheet(() =>
  import("@/components/groups/bill-sheet").then((file) => file.BillSheet),
);
const EveryoneSheet = lazySheet(() =>
  import("@/components/groups/balance-sheets").then(
    (file) => file.EveryoneSheet,
  ),
);
const PersonSheet = lazySheet(() =>
  import("@/components/groups/balance-sheets").then((file) => file.PersonSheet),
);
const PaymentsSheet = lazySheet(() =>
  import("@/components/groups/balance-sheets").then(
    (file) => file.PaymentsSheet,
  ),
);
const MoreSheet = lazySheet(() =>
  import("@/components/groups/more-sheet").then((file) => file.MoreSheet),
);
const PeopleSheet = lazySheet(() =>
  import("@/components/groups/people-sheet").then((file) => file.PeopleSheet),
);
const GotItSheet = lazySheet(() =>
  import("@/components/groups/got-it-sheet").then((file) => file.GotItSheet),
);
const RemindSheet = lazySheet(() =>
  import("@/components/groups/remind-sheet").then((file) => file.RemindSheet),
);
const SettleSheet = lazySheet(() =>
  import("@/components/groups/settle-sheet").then((file) => file.SettleSheet),
);

/** Payments on the screen before the rest go behind a row. */
const SHOWN = 3;

type Item =
  | { kind: "bill"; at: string; created: string; bill: GroupBill }
  | {
      kind: "settlement";
      at: string;
      created: string;
      settlement: GroupSettlement;
    };

/**
 * One group: where you stand and everyone else beside you, who should pay
 * whom, and every bill and payment by day, newest first.
 */
export function GroupScreen({
  group,
  today,
  posting,
  moreOpen,
  onMoreChange,
}: {
  group: GroupDetail;
  today: string;
  posting: Posting;
  /** The header's button opens it. */
  moreOpen: boolean;
  onMoreChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const format = useFormatMoney();
  const [adding, setAdding] = React.useState(false);
  const [settleOpen, setSettleOpen] = React.useState(false);
  const [preset, setPreset] = React.useState<SettlePreset | undefined>();
  const [peopleOpen, setPeopleOpen] = React.useState(false);
  const [everyoneOpen, setEveryoneOpen] = React.useState(false);
  const [paymentsOpen, setPaymentsOpen] = React.useState(false);
  const [person, setPerson] = React.useState<GroupMember | null>(null);
  const [openItem, setOpenItem] = React.useState<Item | null>(null);
  const [removing, setRemoving] = React.useState<Item | null>(null);
  const [editingBill, setEditingBill] = React.useState<GroupBill | null>(null);
  const [deletingItem, setDeletingItem] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);
  const [ending, setEnding] = React.useState<"leave" | "delete" | null>(null);
  const leaving = useLast(ending) === "leave";
  const [endingPending, startEnding] = React.useTransition();
  const [gotIt, setGotIt] = React.useState<GroupSettlement | null>(null);
  const [reminder, setReminder] = React.useState<Reminder | null>(null);
  /** The payment being answered, asked about again or taken out. */
  const [busy, setBusy] = React.useState<string | null>(null);

  const choices: MemberChoice[] = group.members.map((member) => ({
    id: member.id,
    name: member.name,
    isMe: member.isMe,
    joined: member.joined,
    upiId: member.upiId,
  }));
  const byId = new Map(choices.map((member) => [member.id, member]));
  const me = group.members.find((member) => member.isMe);
  const myNet = BigInt(me?.net ?? "0");
  const waiting = group.settlements.filter(
    (payment) => payment.state === "waiting",
  );
  // What is left to pay once those arrive, for the suggestions and the sheet.
  const nets = React.useMemo(
    () =>
      netsOnceArrived(
        new Map(group.members.map((member) => [member.id, BigInt(member.net)])),
        group.settlements.filter((payment) => payment.state === "waiting"),
      ),
    [group.members, group.settlements],
  );
  const owing = group.members.filter(
    (member) => BigInt(member.net) < 0n,
  ).length;

  // Up to fifteen people are worked out exactly, which is worth doing once.
  const payments = React.useMemo(() => {
    // Yours first: those are the ones you can act on.
    const place = (payment: Payment) =>
      isMine(payment, group.myMemberId) ? 0 : 1;
    return suggestPayments(
      group.members.map((member) => ({
        id: member.id,
        name: member.name,
        net: nets.get(member.id) ?? 0n,
      })),
    ).sort((a, b) => place(a) - place(b));
  }, [group.members, group.myMemberId, nets]);
  const withYou = payments.filter((payment) =>
    isMine(payment, group.myMemberId),
  ).length;
  // Three of them, yours if there are any; the rest are one tap away.
  const shown =
    payments.length <= SHOWN
      ? payments
      : payments.slice(0, Math.min(SHOWN, withYou || SHOWN));
  const level = group.members.every((member) => BigInt(member.net) === 0n);
  const square = level && waiting.length === 0 && group.bills.length > 0;

  const items: Item[] = [
    ...group.bills.map((bill) => ({
      kind: "bill" as const,
      at: bill.spentOn,
      created: bill.createdAt,
      bill,
    })),
    ...group.settlements.map((settlement) => ({
      kind: "settlement" as const,
      at: settlement.settledOn,
      created: settlement.createdAt,
      settlement,
    })),
  ].sort(
    (a, b) => b.at.localeCompare(a.at) || b.created.localeCompare(a.created),
  );

  const days: { key: string; items: Item[] }[] = [];
  for (const item of items) {
    const day = days.at(-1);
    if (day?.key === item.at) day.items.push(item);
    else days.push({ key: item.at, items: [item] });
  }

  // A day says no month of its own, so once one is not from this month they
  // all stand under theirs.
  const months = days.some((day) => day.key.slice(0, 7) !== today.slice(0, 7));

  const billOpen = React.useRef(false);
  billOpen.current = adding || editingBill !== null;
  // A bill that was closed unsaved: the screen it was on, again.
  React.useEffect(
    () =>
      onResumeBill(group.id, (kept) => {
        if (billOpen.current) return false;
        if (kept.editing) setEditingBill(kept.editing);
        else setAdding(true);
        return true;
      }),
    [group.id],
  );

  function settle(next?: SettlePreset) {
    setPreset(next);
    setSettleOpen(true);
  }

  function record(payment: Payment) {
    setPaymentsOpen(false);
    settle({
      from: payment.fromId,
      to: payment.toId,
      amount: fromMinor(payment.amount, currency.decimals),
    });
  }

  async function saveAnswer(
    payment: GroupSettlement,
    save: () => Promise<{ ok: true } | { ok: false; error: string }>,
    done: string,
  ) {
    setBusy(payment.id);
    try {
      const result = await save();
      if (!result.ok) {
        toast.error(result.error);
        // Most often it was answered or deleted meanwhile: show how it is.
        router.refresh();
        return;
      }
      toast.success(done);
      setGotIt(null);
      setOpenItem(null);
      router.refresh();
    } catch {
      toast.error("Could not save that. Check your connection.");
    } finally {
      setBusy(null);
    }
  }

  function answer(payment: GroupSettlement, got: boolean) {
    const from = who(byId.get(payment.fromMember));
    // Only your own money, in your own currency, has an account to go to.
    if (got && posting.allowed && payment.toMember === group.myMemberId) {
      setOpenItem(null);
      setGotIt(payment);
      return;
    }
    void saveAnswer(
      payment,
      () => answerPayment({ settlementId: payment.id, groupId: group.id, got }),
      got ? "Payment confirmed" : `${from} will see it has not arrived`,
    );
  }

  /** A nudge about what somebody owes you, or has not confirmed. */
  function remindToPay(payment: Payment) {
    setReminder({
      name: payment.fromName,
      message: `Hi ${payment.fromName}, you owe me ${format(payment.amount, { paise: "trim" })} for ${group.name}. Could you pay me back when you can?${
        me?.upiId && group.currencyCode === "INR"
          ? ` My UPI ID is ${me.upiId}`
          : ""
      }`,
    });
  }

  function remindToConfirm(payment: GroupSettlement) {
    const asked = who(byId.get(payment.askedOf));
    const from = byId.get(payment.fromMember);
    const whom =
      payment.askedOf === payment.toMember
        ? "you"
        : who(byId.get(payment.toMember));
    const amount = format(BigInt(payment.amount), { paise: "trim" });
    setReminder({
      name: asked,
      message: `Hi ${asked}, ${from?.isMe ? "I" : who(from)} paid ${whom} ${amount} for ${group.name} on ${dayOf(payment.settledOn)}. Could you open the group in Paisa and tap Got it?`,
    });
  }

  function chooseMore(choice: MoreChoice) {
    onMoreChange(false);
    if (choice === "people") setPeopleOpen(true);
    else if (choice === "rename") setRenaming(true);
    else setEnding(choice);
  }

  async function removeItem(item: Item) {
    setDeletingItem(true);
    try {
      const result =
        item.kind === "bill"
          ? await deleteBill({ billId: item.bill.id, groupId: group.id })
          : await deleteSettlement({
              settlementId: item.settlement.id,
              groupId: group.id,
            });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      willLeave([idOf(item)]);
      toast.success(
        item.kind === "bill" ? `${item.bill.note} deleted` : "Payment deleted",
      );
      setRemoving(null);
      setOpenItem(null);
      router.refresh();
    } catch {
      toast.error("Could not delete that. Check your connection.");
    } finally {
      setDeletingItem(false);
    }
  }

  function row(item: Item) {
    const remove: RowAction | undefined = canChange(item)
      ? {
          label: "Delete",
          icon: Trash2,
          tone: "destructive",
          onAction: () => setRemoving(item),
        }
      : undefined;
    // A bill can change; a payment is deleted and recorded again.
    const edit: RowAction | undefined =
      item.kind === "bill" && item.bill.canChange
        ? {
            label: "Edit",
            icon: Pencil,
            onAction: () => setEditingBill(item.bill),
          }
        : undefined;
    const menu = [edit, remove].filter((action): action is RowAction =>
      Boolean(action),
    );
    const common = {
      onClick: () => setOpenItem(item),
      swipeLeft: remove,
      swipeRight: edit,
      menu: menu.length ? menu : undefined,
      hoverActions: menu.length ? (
        <>
          {menu.map((action) => (
            <Button
              key={action.label}
              variant="ghost"
              size="icon-touch"
              aria-label={action.label}
              onClick={(event) => {
                event.stopPropagation();
                action.onAction();
              }}
            >
              <action.icon className="size-4" aria-hidden="true" />
            </Button>
          ))}
        </>
      ) : undefined,
    };

    if (item.kind === "bill") {
      const bill = item.bill;
      const myShare = bill.shares.find(
        (share) => share.memberId === group.myMemberId,
      );
      const payer = byId.get(bill.paidBy);
      return (
        <FoldRow key={`b-${bill.id}`} ids={bill.id}>
          <ListRow
            {...common}
            leading={<Tile icon="ReceiptText" size="md" />}
            title={bill.note}
            subtitle={`${who(payer)} paid`}
            trailing={
              <span>
                <Amount value={BigInt(bill.amount)} />
              </span>
            }
            trailingMeta={
              myShare && BigInt(myShare.amount) > 0n ? (
                <span className="text-text-secondary text-sm">
                  Yours <Amount value={BigInt(myShare.amount)} />
                </span>
              ) : (
                <span className="text-text-secondary text-sm">Not yours</span>
              )
            }
          />
        </FoldRow>
      );
    }

    const payment = item.settlement;
    return (
      <FoldRow key={`s-${payment.id}`} ids={payment.id}>
        <ListRow
          {...common}
          leading={<Tile icon="ArrowLeftRight" size="md" />}
          title={`${who(byId.get(payment.fromMember))} paid ${
            byId.get(payment.toMember)?.isMe
              ? "you"
              : who(byId.get(payment.toMember))
          }`}
          subtitle={stateOf(payment, byId)}
          trailing={
            <span>
              <Amount value={BigInt(payment.amount)} />
            </span>
          }
        />
      </FoldRow>
    );
  }

  return (
    <div className="space-y-2">
      {square ? (
        <Card as="section" className="flex items-center gap-3 p-4">
          <DrawnCheck still className="text-income size-8" />
          <p>
            <span className="block text-xl font-extrabold">All square</span>
            <span className="text-text-secondary block text-sm">
              Nobody owes anybody
            </span>
          </p>
        </Card>
      ) : (
        <HeroStat
          label={
            myNet > 0n
              ? "owed to you"
              : myNet < 0n
                ? "you owe"
                : "owed either way"
          }
          value={<Amount value={size(myNet)} />}
          tone={myNet > 0n ? "income" : myNet < 0n ? "expense" : "default"}
        >
          {!level ? (
            <BalanceChart
              members={group.members}
              onEveryone={() => setEveryoneOpen(true)}
              onPerson={setPerson}
            />
          ) : (
            <div className="border-hairline mt-3 border-t pt-2">
              <FaceStack
                people={choices.map((member) => ({
                  id: member.id,
                  name: who(member),
                }))}
              />
            </div>
          )}
        </HeroStat>
      )}

      <WaitingPayments
        payments={group.settlements}
        members={byId}
        busy={busy}
        onAnswer={answer}
        onAgain={(payment) =>
          void saveAnswer(
            payment,
            () =>
              askPaymentAgain({
                settlementId: payment.id,
                groupId: group.id,
              }),
            payment.canAnswer
              ? "Waiting to be confirmed again"
              : `Asked ${who(byId.get(payment.askedOf))} again`,
          )
        }
        onRemind={remindToConfirm}
        onOpen={(settlement) =>
          setOpenItem({
            kind: "settlement",
            at: settlement.settledOn,
            created: settlement.createdAt,
            settlement,
          })
        }
      />

      {payments.length > 0 ? (
        <Section
          title="Settle up"
          trailing={
            <HeadingButton icon={HandCoins} onClick={() => settle()}>
              Other
            </HeadingButton>
          }
        >
          <ListCard>
            {shown.map((payment) => {
              const from = byId.get(payment.fromId);
              const to = byId.get(payment.toId);
              return (
                <li
                  key={`${payment.fromId}-${payment.toId}`}
                  className="flex min-h-16 items-center gap-3 py-2"
                >
                  <Initials name={(from?.isMe ? to?.name : from?.name) ?? ""} />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug font-semibold">
                      {paymentWords(from, to)}
                    </span>
                    <span className="text-text-secondary block text-sm">
                      <Amount value={payment.amount} />
                    </span>
                  </span>
                  <span className="-ml-2 flex shrink-0 items-center gap-1">
                    {to?.isMe ? (
                      <Button
                        variant="ghost"
                        size="icon-touch"
                        aria-label={`Remind ${who(from)}`}
                        onClick={() => remindToPay(payment)}
                      >
                        <MessageSquare className="size-5" aria-hidden="true" />
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      size="touch"
                      // Starts with what the button says, for voice control.
                      aria-label={`Paid: ${who(from)} to ${to?.isMe ? "you" : who(to)}`}
                      onClick={() => record(payment)}
                    >
                      <Check className="size-4" aria-hidden="true" />
                      Paid
                    </Button>
                  </span>
                </li>
              );
            })}
            {shown.length < payments.length ? (
              <li>
                <button
                  type="button"
                  onClick={() => setPaymentsOpen(true)}
                  className="flex min-h-14 w-full items-center gap-3 text-left"
                >
                  <span className="min-w-0 flex-1 font-semibold">
                    {payments.length} payments in all
                  </span>
                  <span className="text-text-secondary text-sm">
                    {withYou > 0 ? `${withYou} with you` : "None with you"}
                  </span>
                  <ChevronRight
                    className="text-text-secondary size-4 shrink-0"
                    aria-hidden="true"
                  />
                </button>
              </li>
            ) : null}
          </ListCard>
        </Section>
      ) : null}

      <Section
        title="Bills"
        count={group.bills.length}
        trailing={
          items.length > 0 ? (
            <HeadingButton icon={Plus} onClick={() => setAdding(true)}>
              Add bill
            </HeadingButton>
          ) : null
        }
      >
        {items.length > 0 ? (
          days.map((day, index) => (
            <React.Fragment key={day.key}>
              {months &&
              days[index - 1]?.key.slice(0, 7) !== day.key.slice(0, 7) ? (
                <MonthHeading day={day.key} />
              ) : null}
              <DayCard
                day={day.key}
                today={today}
                label={dayOf(day.key)}
                ids={day.items.map(idOf)}
              >
                {day.items.map(row)}
              </DayCard>
            </React.Fragment>
          ))
        ) : (
          <EmptyState
            icon={Receipt}
            title="No bills yet"
            description="Add the first one: who paid, how much, and who it was for."
            action={
              <Button size="touch" onClick={() => setAdding(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Add bill
              </Button>
            }
          />
        )}
      </Section>

      <EveryoneSheet
        open={everyoneOpen}
        onOpenChange={setEveryoneOpen}
        group={group}
        onPerson={(member) => {
          setEveryoneOpen(false);
          setPerson(member);
        }}
      />
      <PersonSheet
        open={person !== null}
        onOpenChange={(next) => {
          if (!next) setPerson(null);
        }}
        member={person}
        group={group}
      />
      <PaymentsSheet
        open={paymentsOpen}
        onOpenChange={setPaymentsOpen}
        payments={payments}
        members={byId}
        myMemberId={group.myMemberId}
        onPick={record}
      />
      <MoreSheet
        open={moreOpen}
        onOpenChange={onMoreChange}
        group={group}
        onChoose={chooseMore}
      />
      <BillSheet
        open={adding || editingBill !== null}
        onOpenChange={(next) => {
          if (next) return;
          setAdding(false);
          setEditingBill(null);
        }}
        group={group}
        members={choices}
        today={today}
        posting={posting}
        editing={editingBill}
      />
      <SettleSheet
        open={settleOpen}
        onOpenChange={setSettleOpen}
        groupId={group.id}
        groupName={group.name}
        members={choices}
        nets={nets}
        waiting={waiting}
        today={today}
        posting={posting}
        preset={preset}
      />
      <GotItSheet
        open={gotIt !== null}
        payment={gotIt}
        from={who(byId.get(gotIt?.fromMember ?? ""))}
        posting={posting}
        saving={gotIt !== null && busy === gotIt.id}
        onOpenChange={(next) => {
          if (!next) setGotIt(null);
        }}
        onConfirm={(accountId) => {
          if (!gotIt) return;
          void saveAnswer(
            gotIt,
            () =>
              answerPayment({
                settlementId: gotIt.id,
                groupId: group.id,
                got: true,
                accountId,
              }),
            "Payment confirmed",
          );
        }}
      />
      <RemindSheet
        open={reminder !== null}
        reminder={reminder}
        onOpenChange={(next) => {
          if (!next) setReminder(null);
        }}
      />
      <PeopleSheet
        open={peopleOpen}
        onOpenChange={setPeopleOpen}
        groupId={group.id}
        members={group.members}
        isOwner={group.isOwner}
        takesUpi={group.currencyCode === "INR"}
      />
      <ItemSheet
        item={openItem}
        onClose={() => setOpenItem(null)}
        members={byId}
        busy={busy !== null}
        onAnswer={answer}
        onTakeOut={(payment) =>
          void saveAnswer(
            payment,
            () =>
              takePaymentOut({
                settlementId: payment.id,
                groupId: group.id,
              }),
            "Taken out of your records",
          )
        }
        onDelete={(item) => setRemoving(item)}
        onEdit={(bill) => {
          setOpenItem(null);
          setEditingBill(bill);
        }}
      />
      <RenameGroupSheet
        open={renaming}
        onOpenChange={setRenaming}
        groupId={group.id}
        name={group.name}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        title={
          removing?.kind === "bill"
            ? `Delete ${removing.bill.note}?`
            : "Delete this payment?"
        }
        description={
          removing?.kind === "bill"
            ? "Everybody's share of it goes, and anything it put in your own records is taken out."
            : `${
                removing?.settlement.state === "confirmed"
                  ? "The balances go back to before it"
                  : "It is not in the balances yet"
              }, and anything it put in your own records is taken out.`
        }
        pending={deletingItem}
        onConfirm={() => {
          if (removing) void removeItem(removing);
        }}
      />
      <ConfirmDialog
        open={ending !== null}
        onOpenChange={(next) => {
          if (!next) setEnding(null);
        }}
        title={leaving ? `Leave ${group.name}?` : `Delete ${group.name}?`}
        description={
          leaving
            ? `${
                myNet < 0n
                  ? `You still owe ${format(-myNet)}. `
                  : myNet > 0n
                    ? `You are still owed ${format(myNet)}. `
                    : ""
              }You stop seeing it. Your name and your share of its bills stay, so everyone else's sums still add up.${
                group.isOwner ? " Somebody else will look after it." : ""
              }`
            : `${
                owing > 0
                  ? `${owing} ${owing === 1 ? "person still owes" : "people still owe"} money here. `
                  : ""
              }Its bills and payments go for everyone in it. What they put in anyone's own records stays, because that money really moved.`
        }
        hold={!leaving}
        confirmLabel={leaving ? "Leave group" : "Delete"}
        pending={endingPending}
        onConfirm={() =>
          startEnding(async () => {
            const result =
              ending === "delete"
                ? await deleteGroup({ groupId: group.id })
                : await leaveGroup({ groupId: group.id });
            if (result && !result.ok) toast.error(result.error);
          })
        }
      />
    </div>
  );
}

function idOf(item: Item) {
  return item.kind === "bill" ? item.bill.id : item.settlement.id;
}

/** One you are asked about is answered, not deleted, unless you said it. */
function canChange(item: Item) {
  return item.kind === "bill"
    ? item.bill.canChange
    : item.settlement.canChange &&
        (item.settlement.mine || !item.settlement.canAnswer);
}

/** Where a payment stands, under its name. */
function stateOf(
  payment: GroupSettlement,
  members: Map<string, MemberChoice>,
): string {
  if (payment.state === "confirmed") return "Settling up";
  if (payment.state === "refused") return "Not arrived yet";
  const to = members.get(payment.askedOf);
  return `Waiting for ${to?.isMe ? "you" : who(to)}`;
}

/** A bill or payment in full: who paid, each share, and what you may do. */
function ItemSheet({
  item,
  onClose,
  members,
  busy,
  onAnswer,
  onTakeOut,
  onDelete,
  onEdit,
}: {
  item: Item | null;
  onClose: () => void;
  members: Map<string, MemberChoice>;
  /** Something about it is being saved. */
  busy: boolean;
  onAnswer: (payment: GroupSettlement, got: boolean) => void;
  onTakeOut: (payment: GroupSettlement) => void;
  onDelete: (item: Item) => void;
  onEdit: (bill: GroupBill) => void;
}) {
  const allowed = item !== null && canChange(item);
  const payment = item?.kind === "settlement" ? item.settlement : null;
  const answering = payment?.canAnswer ?? false;
  const changedBy =
    item?.kind === "bill" && item.bill.changedBy
      ? members.get(item.bill.changedBy)
      : undefined;

  return (
    <ResponsiveSheet
      open={item !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={item?.kind === "bill" ? item.bill.note : "Payment"}
      description={
        item?.kind === "bill"
          ? `${who(members.get(item.bill.paidBy))} paid on ${dayOf(item.bill.spentOn)}, split ${
              item.bill.split === "equal"
                ? "equally"
                : item.bill.shares.some((share) => share.parts !== null)
                  ? "by shares"
                  : "by amount"
            }`
          : item
            ? `${who(members.get(item.settlement.fromMember))} paid ${who(
                members.get(item.settlement.toMember),
              )} on ${dayOf(item.settlement.settledOn)}`
            : undefined
      }
    >
      <SheetBody>
        {item?.kind === "bill" ? (
          <BillShares bill={item.bill} members={members} />
        ) : payment ? (
          <p>
            <span className="block text-base font-semibold">
              <Amount value={BigInt(payment.amount)} />
            </span>
            {payment.state === "confirmed" ? null : (
              <span className="text-text-secondary block text-sm">
                {`${stateOf(payment, members)}, so it is not in the balances`}
              </span>
            )}
          </p>
        ) : null}
        {changedBy ? (
          <p className="text-text-secondary text-sm">
            Last changed by {changedBy.isMe ? "you" : changedBy.name}
          </p>
        ) : null}
        {payment?.postedBy && !answering ? (
          <p className="text-text-secondary text-sm">
            {`It is in ${payment.postedBy}'s own records. They take it out of them before it can be deleted.`}
          </p>
        ) : item && !allowed && !answering ? (
          <p className="text-text-secondary text-sm">
            {item.kind === "bill"
              ? "The person who added it can change or delete it. So can whoever paid or looks after the group, unless it is in that person's own records."
              : "The two people in it, whoever recorded it and whoever looks after the group can delete it."}
          </p>
        ) : null}
      </SheetBody>
      <SheetFooter>
        {answering && payment?.state === "waiting" ? null : (
          <Button
            variant="outline"
            size="main"
            className="flex-1"
            onClick={onClose}
          >
            Close
          </Button>
        )}
        {payment && answering ? (
          <>
            {payment.state === "waiting" ? (
              <Button
                variant="outline"
                size="main"
                className="flex-1"
                disabled={busy}
                onClick={() => onAnswer(payment, false)}
              >
                Not yet
              </Button>
            ) : null}
            <Button
              size="main"
              className="flex-1"
              disabled={busy}
              onClick={() => onAnswer(payment, true)}
            >
              <Check className="size-4" aria-hidden="true" />
              Got it
            </Button>
          </>
        ) : null}
        {payment && payment.posted && !allowed ? (
          <Button
            variant="outline"
            size="main"
            className="flex-1"
            disabled={busy}
            onClick={() => onTakeOut(payment)}
          >
            Take out of mine
          </Button>
        ) : null}
        {item?.kind === "bill" && allowed ? (
          <Button
            variant="outline"
            size="main"
            className="flex-1"
            onClick={() => onEdit(item.bill)}
          >
            <Pencil className="size-4" aria-hidden="true" />
            Edit
          </Button>
        ) : null}
        {item && allowed ? (
          <Button
            variant="destructive"
            size="main"
            className="flex-1"
            onClick={() => onDelete(item)}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Delete
          </Button>
        ) : null}
      </SheetFooter>
    </ResponsiveSheet>
  );
}

/** Shares written out at once; more than this many are folded away. */
const LISTED = 6;

/** What a bill came to and for whom: a line each, or one for many people. */
function BillShares({
  bill,
  members,
}: {
  bill: GroupBill;
  members: Map<string, MemberChoice>;
}) {
  // You, then by name: with fifteen people a name has to be found.
  const place = (share: GroupBill["shares"][number]) => {
    const member = members.get(share.memberId);
    return member?.isMe ? "" : (member?.name ?? "");
  };
  const shares = [...bill.shares].sort((a, b) =>
    place(a).localeCompare(place(b)),
  );
  const each = shares[0]?.amount;
  // Not when a paisa was left over: then the shares are not all one figure.
  const same = shares.every((share) => share.amount === each);
  const mine = shares.find((share) => members.get(share.memberId)?.isMe);
  const many = shares.length > LISTED;

  const list = (
    <dl className="divide-hairline divide-y" aria-label="Shares">
      {shares.map((share) => (
        <Fact key={share.memberId} label={who(members.get(share.memberId))}>
          <Amount value={BigInt(share.amount)} />
        </Fact>
      ))}
    </dl>
  );

  return (
    <>
      {many ? null : list}
      <dl className="divide-hairline divide-y">
        <Fact label="Total">
          <Amount value={BigInt(bill.amount)} />
        </Fact>
        {many ? (
          <Fact label={`Between ${shares.length} people`}>
            {same && each ? (
              <>
                <Amount value={BigInt(each)} /> each
              </>
            ) : bill.split === "equal" ? (
              "Equal shares"
            ) : shares.some((share) => share.parts !== null) ? (
              "By shares"
            ) : (
              "By amount"
            )}
          </Fact>
        ) : null}
        {many && !same ? (
          <Fact label="Your share">
            <Amount value={BigInt(mine?.amount ?? "0")} />
          </Fact>
        ) : null}
      </dl>
      {many ? (
        <Fold title="Each person" count={shares.length}>
          {list}
        </Fold>
      ) : null}
    </>
  );
}

function RenameGroupSheet({
  open,
  onOpenChange,
  groupId,
  name: current,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  name: string;
}) {
  const router = useRouter();
  const [name, setName] = React.useState(current);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (open) setName(current);
  }, [open, current]);

  async function save() {
    setSaving(true);
    try {
      const result = await renameGroup({ groupId, name });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Group renamed");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Could not rename the group. Check your connection.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Rename the group"
    >
      <SheetBody>
        <FormRow id="group-rename" label="Name" required>
          {(props) => (
            <Input
              {...props}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
            />
          )}
        </FormRow>
      </SheetBody>
      <SheetActions
        onCancel={() => onOpenChange(false)}
        onConfirm={() => void save()}
        saving={saving}
        disabled={!name.trim()}
      >
        Save name
      </SheetActions>
    </ResponsiveSheet>
  );
}
