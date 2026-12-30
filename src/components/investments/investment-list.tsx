"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Pencil, Trash2 } from "@/components/icons";
import { willLeave } from "@/lib/leaving";
import { toast } from "@/lib/toast";

import { deleteInvestment } from "@/actions/investments";
import { Amount } from "@/components/shared/amount";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ListRow } from "@/components/shared/list-row";
import { FoldRow } from "@/components/shared/fold-row";
import { ListCard } from "@/components/shared/surface";
import { Tile } from "@/components/shared/tile";
import {
  describeCadence,
  type Investment,
  type InvestmentGoal,
  KIND_META,
} from "@/lib/investments";
import { dateFormat } from "@/lib/date-format";
import { lazySheet } from "@/components/shared/lazy-sheet";

const InvestmentSheet = lazySheet(() =>
  import("@/components/investments/investment-sheet").then(
    (file) => file.InvestmentSheet,
  ),
);

/**
 * A list of investments, each a row that opens its page, with Edit and
 * Delete by swipe, long-press and on the page itself. Holdings and a
 * goal's page both draw their lists with it.
 */
export function InvestmentList({
  investments,
  goals,
  today,
  showKind = true,
}: {
  investments: Investment[];
  goals: InvestmentGoal[];
  today: string;
  /** Off under a heading that already names the kind. */
  showKind?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<Investment | null>(null);
  const [deleting, setDeleting] = React.useState<Investment | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);

  async function confirmDelete() {
    const target = deleting;
    if (!target) return;
    setPending(true);
    try {
      const result = await deleteInvestment({ id: target.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      willLeave([target.id]);
      toast.success(`${target.name} deleted.`);
      setDeleteOpen(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <ListCard>
        {investments.map((investment) => (
          <FoldRow key={investment.id} ids={investment.id}>
            <InvestmentRow
              investment={investment}
              showKind={showKind}
              onEdit={() => setEditing(investment)}
              onDelete={() => {
                setDeleting(investment);
                setDeleteOpen(true);
              }}
            />
          </FoldRow>
        ))}
      </ListCard>

      <InvestmentSheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        investment={editing}
        goals={goals}
        today={today}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${deleting?.name ?? "this investment"}?`}
        description={`Its ${deleting?.entryCount ?? 0} ${
          deleting?.entryCount === 1 ? "entry goes" : "entries go"
        } with it. To keep the history, close it instead.`}
        hold
        pending={pending}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}

function InvestmentRow({
  investment,
  showKind = true,
  onEdit,
  onDelete,
}: {
  investment: Investment;
  showKind?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const meta = KIND_META[investment.kind];
  const schedule = investment.schedule;

  const detail = schedule
    ? `${describeCadence(schedule.cadence, schedule.startDate, schedule.anchorDay)}${
        schedule.paused ? ", paused" : ""
      }`
    : investment.maturityDate
      ? `Matures ${formatShortDay(investment.maturityDate)}`
      : showKind
        ? meta.long
        : null;

  const kind =
    showKind && (schedule || investment.maturityDate) ? meta.label : null;
  const subtitle = [
    kind,
    // After the kind it is the middle of the line: "SIP, monthly on the 10th".
    kind && detail ? detail.charAt(0).toLowerCase() + detail.slice(1) : detail,
    investment.platform,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <ListRow
      wrap
      wrapSubtitle
      href={`/investments/${investment.id}`}
      leading={<Tile tint={meta.tint} icon={meta.icon} />}
      title={investment.name}
      subtitle={subtitle || undefined}
      trailing={<Amount value={BigInt(investment.net)} />}
      trailingMeta={
        investment.status === "closed" ? (
          "Closed"
        ) : investment.redeemed > 0 ? (
          <>
            {/* In full, like every other figure on the row. */}
            out <Amount value={BigInt(investment.redeemed)} />
          </>
        ) : (
          `${investment.entryCount} ${investment.entryCount === 1 ? "entry" : "entries"}`
        )
      }
      swipeRight={{ label: "Edit", icon: Pencil, onAction: onEdit }}
      swipeLeft={{
        label: "Delete",
        icon: Trash2,
        tone: "destructive",
        onAction: onDelete,
      }}
      menu={[
        { label: "Edit", icon: Pencil, onAction: onEdit },
        {
          label: "Delete",
          icon: Trash2,
          tone: "destructive",
          onAction: onDelete,
        },
      ]}
    />
  );
}

function formatShortDay(day: string): string {
  return dateFormat({
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${day}T00:00:00Z`));
}
