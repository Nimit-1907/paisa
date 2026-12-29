"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import {
  Check,
  HandCoins,
  Loader2,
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
import { BillSheet } from "@/components/groups/bill-sheet";
import { InviteCard } from "@/components/groups/invite-card";
import { PeopleSheet } from "@/components/groups/people-sheet";
import {
  type SettlePreset,
  SettleSheet,
} from "@/components/groups/settle-sheet";
import {
  type MemberChoice,
  type Posting,
  who,
} from "@/components/groups/types";
import { useCurrency } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroStat } from "@/components/shared/hero-stat";
import { ListRow, type RowAction } from "@/components/shared/list-row";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { SectionHeader } from "@/components/shared/section-header";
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
  addOpen,
  onAddOpenChange,
}: {
  group: GroupDetail;
  today: string;
  posting: Posting;
  /** The header's Add bill, which lives outside this component. */
  addOpen: boolean;
  onAddOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const currency = useCurrency();
  const [settleOpen, setSettleOpen] = React.useState(false);
  const [preset, setPreset] = React.useState<SettlePreset | undefined>();
  const [peopleOpen, setPeopleOpen] = React.useState(false);
  const [openItem, setOpenItem] = React.useState<Item | null>(null);
  const [removing, setRemoving] = React.useState<Item | null>(null);
  const [editingBill, setEditingBill] = React.useState<GroupBill | null>(null);
  const [deletingItem, setDeletingItem] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);
  const [ending, setEnding] = React.useState(false);
  const [endingPending, startEnding] = React.useTransition();

  const choices: MemberChoice[] = group.members.map((member) => ({
    id: member.id,
    name: member.name,
    isMe: member.isMe,
  }));
  const byId = new Map(choices.map((member) => [member.id, member]));
  const me = group.members.find((member) => member.isMe);
  const myNet = BigInt(me?.net ?? "0");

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

  function itemMine(item: Item) {
    return item.kind === "bill" ? item.bill.mine : item.settlement.mine;
  }

  function row(item: Item) {
    const remove: RowAction | undefined = itemMine(item)
      ? {
          label: "Delete",
          icon: Trash2,
          tone: "destructive",
          onAction: () => setRemoving(item),
        }
      : undefined;
    // A bill you added can change; a payment is deleted and recorded again.
    const edit: RowAction | undefined =
      item.kind === "bill" && item.bill.mine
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
        <li key={`b-${bill.id}`}>
          <ListRow
            {...common}
            leading={<Tile icon="ReceiptText" size="md" />}
            title={bill.note}
            subtitle={`${who(payer)} paid · ${dayOf(bill.spentOn)}`}
            trailing={
              <span className="text-sm font-semibold">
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
        </li>
      );
    }

    const payment = item.settlement;
    return (
      <li key={`s-${payment.id}`}>
        <ListRow
          {...common}
          leading={<Tile icon="ArrowLeftRight" size="md" />}
          title={`${who(byId.get(payment.fromMember))} paid ${
            byId.get(payment.toMember)?.isMe
              ? "you"
              : who(byId.get(payment.toMember))
          }`}
          subtitle={`Settling up · ${dayOf(payment.settledOn)}`}
          trailing={
            <span className="text-sm font-semibold">
              <Amount value={BigInt(payment.amount)} />
            </span>
          }
        />
      </li>
    );
  }

  return (
    <div className="space-y-6">
      <HeroStat
        label={
          myNet > 0n
            ? "owed to you in this group"
            : myNet < 0n
              ? "you owe in this group"
              : "owed either way"
        }
        value={
          <span
            className={
              myNet > 0n
                ? "text-income"
                : myNet < 0n
                  ? "text-expense"
                  : undefined
            }
          >
            <Amount value={myNet < 0n ? -myNet : myNet} />
          </span>
        }
      />

      {payments.length > 0 ? (
        <section className="space-y-1.5">
          <SectionHeader
            className="min-h-11 items-center"
            title="Settle up"
            description="The fewest payments that square everyone."
            trailing={
              <Button
                variant="ghost"
                size="touch"
                className="px-3"
                onClick={() => settle()}
              >
                <HandCoins className="size-4" aria-hidden="true" />
                Other
              </Button>
            }
          />
          <ListCard>
            {payments.map((payment) => {
              const from = byId.get(payment.fromId);
              const to = byId.get(payment.toId);
              return (
                <li
                  key={`${payment.fromId}-${payment.toId}`}
                  className="flex min-h-16 items-center gap-3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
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
        </section>
      ) : null}

      <section className="space-y-1.5">
        <SectionHeader
          className="min-h-11 items-center"
          title="People"
          count={group.members.length}
          trailing={
            <Button
              variant="ghost"
              size="touch"
              className="px-3"
              onClick={() => setPeopleOpen(true)}
            >
              <Users className="size-4" aria-hidden="true" />
              Manage
            </Button>
          }
        />
        <ListCard>
          {group.members.map((member) => {
            const net = BigInt(member.net);
            return (
              <li key={member.id} className="flex min-h-14 items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {member.isMe ? "You" : member.name}
                  </span>
                  <span className="text-text-secondary block text-sm">
                    {net > 0n ? "Gets back" : net < 0n ? "Owes" : "Settled"}
                  </span>
                </span>
                {net !== 0n ? (
                  <span
                    className={
                      net > 0n
                        ? "text-income text-sm font-semibold"
                        : "text-expense text-sm font-semibold"
                    }
                  >
                    <Amount value={net < 0n ? -net : net} />
                  </span>
                ) : null}
              </li>
            );
          })}
        </ListCard>
      </section>

      <InviteCard
        groupId={group.id}
        groupName={group.name}
        token={group.inviteToken}
        canRenew={group.isOwner}
      />

      <section className="space-y-1.5">
        <SectionHeader
          className="min-h-11 items-center"
          title="Bills and payments"
          count={items.length}
          trailing={
            items.length > 0 ? (
              <Button
                variant="ghost"
                size="touch"
                className="px-3"
                onClick={() => onAddOpenChange(true)}
              >
                <Plus className="size-4" aria-hidden="true" />
                Add bill
              </Button>
            ) : null
          }
        />
        {items.length > 0 ? (
          <ListCard>{items.map(row)}</ListCard>
        ) : (
          <EmptyState
            icon={Receipt}
            title="No bills yet"
            description="Add the first one: who paid, how much, and who it was for."
            action={
              // Outline: the header's Add bill is this screen's one accent.
              <Button
                variant="outline"
                size="touch"
                onClick={() => onAddOpenChange(true)}
              >
                <Plus className="size-4" aria-hidden="true" />
                Add a bill
              </Button>
            }
          />
        )}
      </section>

      <section className="space-y-1.5">
        <SectionHeader title="Group" />
        <div className="flex flex-wrap gap-2">
          {group.isOwner ? (
            <>
              <Button
                variant="outline"
                size="touch"
                onClick={() => setRenaming(true)}
              >
                <Pencil className="size-4" aria-hidden="true" />
                Rename
              </Button>
              <Button
                variant="outline"
                size="touch"
                onClick={() => setEnding(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete group
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              size="touch"
              onClick={() => setEnding(true)}
            >
              <LogOut className="size-4" aria-hidden="true" />
              Leave group
            </Button>
          )}
        </div>
      </section>

      <BillSheet
        open={addOpen || editingBill !== null}
        onOpenChange={(next) => {
          if (next) return;
          onAddOpenChange(false);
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
        today={today}
        posting={posting}
        preset={preset}
      />
      <PeopleSheet
        open={peopleOpen}
        onOpenChange={setPeopleOpen}
        groupId={group.id}
        members={group.members}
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
        open={ending}
        onOpenChange={setEnding}
        title={group.isOwner ? `Delete ${group.name}?` : `Leave ${group.name}?`}
        description={
          group.isOwner
            ? "Its bills and payments go for everyone in it. What they put in anyone's own records stays, because that money really moved."
            : "You stop seeing it. Your name and your share of its bills stay, so everyone else's sums still add up."
        }
        confirmLabel={group.isOwner ? "Delete group" : "Leave group"}
        pending={endingPending}
        onConfirm={() =>
          startEnding(async () => {
            const result = group.isOwner
              ? await deleteGroup({ groupId: group.id })
              : await leaveGroup({ groupId: group.id });
            if (result && !result.ok) toast.error(result.error);
          })
        }
      />
    </div>
  );
}

/** A bill or payment in full: who paid, each share, and Delete if yours. */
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
  const mine = item
    ? item.kind === "bill"
      ? item.bill.mine
      : item.settlement.mine
    : false;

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
            }.`
          : item
            ? `${who(members.get(item.settlement.fromMember))} paid ${who(
                members.get(item.settlement.toMember),
              )} on ${dayOf(item.settlement.settledOn)}.`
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
              <span className="text-sm font-semibold">
                <Amount value={BigInt(item.bill.amount)} />
              </span>
            </li>
          </ul>
        ) : item ? (
          <p className="text-base font-semibold">
            <Amount value={BigInt(item.settlement.amount)} />
          </p>
        ) : null}
        {item && !mine ? (
          <p className="text-text-secondary text-sm">
            Only the person who added it can change or delete it.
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
        {item?.kind === "bill" && mine ? (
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
        {item && mine ? (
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
      <SheetFooter>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button
          size="main"
          className="flex-1"
          disabled={saving || !name.trim()}
          onClick={() => void save()}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-4" aria-hidden="true" />
          )}
          Save name
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
