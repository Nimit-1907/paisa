"use client";

import * as React from "react";

import { willLeave } from "@/lib/leaving";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import {
  Check,
  HandCoins,
  LogOut,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  Users,
} from "@/components/icons";
import { toast } from "@/lib/toast";

import {
  deleteBill,
  deleteGroup,
  deleteSettlement,
  leaveGroup,
  renameGroup,
} from "@/actions/groups";
import { InviteCard } from "@/components/groups/invite-card";
import type { SettlePreset } from "@/components/groups/settle-sheet";
import {
  type MemberChoice,
  type Posting,
  who,
} from "@/components/groups/types";
import { useLast } from "@/components/groups/use-last";
import { useCurrency, useFormatMoney } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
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
import { ActionRow } from "@/components/shared/action-row";
import { HeadingButton } from "@/components/shared/heading-button";
import { Initials } from "@/components/shared/initials";
import { Section } from "@/components/shared/section";
import { ListCard } from "@/components/shared/surface";
import { Tile } from "@/components/shared/tile";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { dateFormat } from "@/lib/date-format";
import { fromMinor } from "@/lib/money";
import type {
  GroupBill,
  GroupDetail,
  GroupSettlement,
} from "@/lib/queries/groups";
import { suggestPayments } from "@/lib/split";
import { lazySheet } from "@/components/shared/lazy-sheet";

const BillSheet = lazySheet(() =>
  import("@/components/groups/bill-sheet").then((file) => file.BillSheet),
);
const PeopleSheet = lazySheet(() =>
  import("@/components/groups/people-sheet").then((file) => file.PeopleSheet),
);
const SettleSheet = lazySheet(() =>
  import("@/components/groups/settle-sheet").then((file) => file.SettleSheet),
);

const DAY = dateFormat({ timeZone: "UTC", day: "numeric", month: "short" });
const dayOf = (iso: string) => DAY.format(new Date(`${iso}T00:00:00Z`));

type Item =
  | { kind: "bill"; at: string; created: string; bill: GroupBill }
  | {
      kind: "settlement";
      at: string;
      created: string;
      settlement: GroupSettlement;
    };

/**
 * One group: where you stand, who should pay whom, the people, and every
 * bill and payment, newest first.
 */
export function GroupScreen({
  group,
  today,
  posting,
}: {
  group: GroupDetail;
  today: string;
  posting: Posting;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const format = useFormatMoney();
  const [adding, setAdding] = React.useState(false);
  const [settleOpen, setSettleOpen] = React.useState(false);
  const [preset, setPreset] = React.useState<SettlePreset | undefined>();
  const [peopleOpen, setPeopleOpen] = React.useState(false);
  const [openItem, setOpenItem] = React.useState<Item | null>(null);
  const [removing, setRemoving] = React.useState<Item | null>(null);
  const [editingBill, setEditingBill] = React.useState<GroupBill | null>(null);
  const [deletingItem, setDeletingItem] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);
  const [ending, setEnding] = React.useState<"leave" | "delete" | null>(null);
  const leaving = useLast(ending) === "leave";
  const [endingPending, startEnding] = React.useTransition();

  const choices: MemberChoice[] = group.members.map((member) => ({
    id: member.id,
    name: member.name,
    isMe: member.isMe,
  }));
  const byId = new Map(choices.map((member) => [member.id, member]));
  const me = group.members.find((member) => member.isMe);
  const myNet = BigInt(me?.net ?? "0");
  const nets = new Map(
    group.members.map((member) => [member.id, BigInt(member.net)]),
  );
  const owing = group.members.filter(
    (member) => BigInt(member.net) < 0n,
  ).length;
  const othersHere = group.members.some(
    (member) => member.joined && !member.isMe,
  );

  const payments = suggestPayments(
    group.members.map((member) => ({
      id: member.id,
      name: member.name,
      net: BigInt(member.net),
    })),
  ).sort((a, b) => {
    // Yours first: those are the ones you can act on.
    const mine = (p: { fromId: string; toId: string }) =>
      p.fromId === group.myMemberId || p.toId === group.myMemberId ? 0 : 1;
    return mine(a) - mine(b);
  });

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

  function settle(next?: SettlePreset) {
    setPreset(next);
    setSettleOpen(true);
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
      willLeave([item.kind === "bill" ? item.bill.id : item.settlement.id]);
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
            subtitle={`${who(payer)} paid, ${dayOf(bill.spentOn)}`}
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
          subtitle={`Settling up, ${dayOf(payment.settledOn)}`}
          trailing={
            <span>
              <Amount value={BigInt(payment.amount)} />
            </span>
          }
        />
      </FoldRow>
    );
  }

  // Coloured by what it means to you, as in Lent and borrowed: green is
  // coming to you, red is yours to pay, and between two others it is neither.
  function toneOf(member: (typeof group.members)[number]): string | undefined {
    if (member.isMe) return myNet > 0n ? "text-income" : "text-expense";
    if (payments.some((p) => p.fromId === member.id && byId.get(p.toId)?.isMe))
      return "text-income";
    if (payments.some((p) => p.toId === member.id && byId.get(p.fromId)?.isMe))
      return "text-expense";
    return undefined;
  }

  return (
    <div className="space-y-2">
      <HeroStat
        label={
          myNet > 0n
            ? "owed to you in this group"
            : myNet < 0n
              ? "you owe in this group"
              : "owed either way"
        }
        value={<Amount value={myNet < 0n ? -myNet : myNet} />}
        tone={myNet > 0n ? "income" : myNet < 0n ? "expense" : "default"}
      >
        <div className="border-hairline mt-3 border-t pt-2">
          <FaceStack
            people={choices.map((member) => ({
              id: member.id,
              name: who(member),
            }))}
          />
        </div>
      </HeroStat>

      <ActionRow
        label="This group"
        actions={[
          ...(group.isOwner
            ? [
                {
                  label: "Rename",
                  icon: Pencil,
                  onAction: () => setRenaming(true),
                },
                {
                  label: "Delete",
                  icon: Trash2,
                  tone: "destructive",
                  onAction: () => setEnding("delete"),
                } as const,
              ]
            : []),
          // Somebody has to be left who can open it.
          ...(othersHere
            ? [
                {
                  label: "Leave",
                  icon: LogOut,
                  tone: "destructive",
                  onAction: () => setEnding("leave"),
                } as const,
              ]
            : []),
        ]}
      />

      {payments.length > 0 ? (
        <Section
          title="Settle up"
          description="The fewest payments that square everyone"
          trailing={
            <HeadingButton icon={HandCoins} onClick={() => settle()}>
              Other
            </HeadingButton>
          }
        >
          <ListCard>
            {payments.map((payment) => {
              const from = byId.get(payment.fromId);
              const to = byId.get(payment.toId);
              return (
                <li
                  key={`${payment.fromId}-${payment.toId}`}
                  className="flex min-h-16 items-center gap-3"
                >
                  <Initials name={from?.name ?? ""} />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug font-semibold">
                      {who(from)} {from?.isMe ? "pay" : "pays"}{" "}
                      {to?.isMe ? "you" : who(to)}
                    </span>
                    <span className="text-text-secondary block text-sm">
                      <Amount value={payment.amount} />
                    </span>
                  </span>
                  <Button
                    variant="outline"
                    size="touch"
                    // Starts with what the button says, for voice control.
                    aria-label={`Paid: ${who(from)} to ${to?.isMe ? "you" : who(to)}`}
                    onClick={() =>
                      settle({
                        from: payment.fromId,
                        to: payment.toId,
                        amount: fromMinor(payment.amount, currency.decimals),
                      })
                    }
                  >
                    <Check className="size-4" aria-hidden="true" />
                    Paid
                  </Button>
                </li>
              );
            })}
          </ListCard>
        </Section>
      ) : null}

      <Section
        title="Bills and payments"
        count={items.length}
        trailing={
          items.length > 0 ? (
            <HeadingButton icon={Plus} onClick={() => setAdding(true)}>
              Add bill
            </HeadingButton>
          ) : null
        }
      >
        {items.length > 0 ? (
          <ListCard>{items.map(row)}</ListCard>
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

      <Section
        title="People"
        count={group.members.length}
        trailing={
          <HeadingButton icon={Users} onClick={() => setPeopleOpen(true)}>
            Manage
          </HeadingButton>
        }
      >
        <ListCard>
          {group.members.map((member) => {
            const net = BigInt(member.net);
            return (
              <li key={member.id} className="flex min-h-14 items-center gap-3">
                <Initials name={member.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {member.isMe ? "You" : member.name}
                  </span>
                  <span className="text-text-secondary block text-sm">
                    {net > 0n ? "Gets back" : net < 0n ? "Owes" : "Settled"}
                  </span>
                </span>
                {net !== 0n ? (
                  <span className={cn("font-semibold", toneOf(member))}>
                    <Amount value={net < 0n ? -net : net} />
                  </span>
                ) : null}
              </li>
            );
          })}
        </ListCard>
      </Section>

      <InviteCard
        groupId={group.id}
        groupName={group.name}
        token={group.inviteToken}
        canRenew={group.isOwner}
      />

      <BillSheet
        open={adding || editingBill !== null}
        onOpenChange={(next) => {
          if (next) return;
          setAdding(false);
          setEditingBill(null);
        }}
        groupId={group.id}
        members={choices}
        today={today}
        posting={posting}
        editing={editingBill}
      />
      <SettleSheet
        open={settleOpen}
        onOpenChange={setSettleOpen}
        groupId={group.id}
        members={choices}
        nets={nets}
        today={today}
        posting={posting}
        preset={preset}
      />
      <PeopleSheet
        open={peopleOpen}
        onOpenChange={setPeopleOpen}
        groupId={group.id}
        members={group.members}
        isOwner={group.isOwner}
      />
      <ItemSheet
        item={openItem}
        onClose={() => setOpenItem(null)}
        members={byId}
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
            : "The balances go back to before it, and anything it put in your own records is taken out."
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

function canChange(item: Item) {
  return item.kind === "bill" ? item.bill.canChange : item.settlement.canChange;
}

/** A bill or payment in full: who paid, each share, and what you may do. */
function ItemSheet({
  item,
  onClose,
  members,
  onDelete,
  onEdit,
}: {
  item: Item | null;
  onClose: () => void;
  members: Map<string, MemberChoice>;
  onDelete: (item: Item) => void;
  onEdit: (bill: GroupBill) => void;
}) {
  const allowed = item !== null && canChange(item);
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
              item.bill.split === "equal" ? "equally" : "by amount"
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
          <ul className="divide-hairline divide-y" aria-label="Shares">
            {item.bill.shares.map((share) => (
              <li
                key={share.memberId}
                className="flex min-h-12 items-center justify-between gap-3"
              >
                <span className="truncate text-sm font-semibold">
                  {who(members.get(share.memberId))}
                </span>
                <span className="text-sm">
                  <Amount value={BigInt(share.amount)} />
                </span>
              </li>
            ))}
            <li className="flex min-h-12 items-center justify-between gap-3">
              <span className="text-sm font-semibold">Total</span>
              <span>
                <Amount value={BigInt(item.bill.amount)} />
              </span>
            </li>
          </ul>
        ) : item ? (
          <p className="text-base font-semibold">
            <Amount value={BigInt(item.settlement.amount)} />
          </p>
        ) : null}
        {changedBy ? (
          <p className="text-text-secondary text-sm">
            Last changed by {changedBy.isMe ? "you" : changedBy.name}
          </p>
        ) : null}
        {item && !allowed ? (
          <p className="text-text-secondary text-sm">
            {item.kind === "bill"
              ? "The person who added it can change or delete it. So can whoever paid or looks after the group, unless it is in that person's own records."
              : "The person who recorded it can delete it. So can the two people in it or whoever looks after the group, unless it is in that person's own records."}
          </p>
        ) : null}
      </SheetBody>
      <SheetFooter>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          onClick={onClose}
        >
          Close
        </Button>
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
