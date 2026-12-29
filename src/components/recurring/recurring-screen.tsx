"use client";

import * as React from "react";

import {
  Check,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  SkipForward,
  Trash2,
} from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import { EmptyNote, EmptyState } from "@/components/shared/empty-state";
import { HeroSplit, HeroStat } from "@/components/shared/hero-stat";
import { HeadingButton } from "@/components/shared/heading-button";
import { ListRow, type RowAction } from "@/components/shared/list-row";
import { Section } from "@/components/shared/section";
import { DeleteRuleDialog } from "@/components/recurring/delete-rule-dialog";
import { DateTile } from "@/components/shared/date-tile";
import { ListCard } from "@/components/shared/surface";
import type { RulePrefill } from "@/components/recurring/rule-sheet";
import { RecurringSuggestions } from "@/components/recurring/recurring-suggestions";
import type { SuggestedRule } from "@/lib/recurring-suggest";
import { useRuleActions } from "@/components/recurring/use-rule-actions";
import type {
  AccountOption,
  CategoryOption,
} from "@/components/shared/entry-pickers";
import { Button } from "@/components/ui/button";
import { DUE_SOON_DAYS } from "@/lib/due-soon";
import {
  type RecurringRule,
  ruleTitle,
  scheduleOf,
} from "@/lib/recurring-rule";
import { dayDifference, describeSchedule } from "@/lib/recurrence";
import { deductionTotals } from "@/lib/recurring-summary";
import { cn } from "@/lib/utils";
import { lazySheet } from "@/components/shared/lazy-sheet";

const RuleSheet = lazySheet(() =>
  import("@/components/recurring/rule-sheet").then((file) => file.RuleSheet),
);

/**
 * The Recurring screen.
 *
 * Active rules first, because those are the ones that will take money; paused
 * ones are kept rather than deleted, since "stop charging me for a while" is
 * much more common than "I never want this again".
 */
export function RecurringScreen({
  rules,
  suggestions,
  accounts,
  categories,
  today,
}: {
  rules: RecurringRule[];
  /** Records added by hand on a steady rhythm, offered as rules. */
  suggestions: SuggestedRule[];
  accounts: AccountOption[];
  categories: CategoryOption[];
  /** `yyyy-mm-dd` where the user is, for "Today"/"Tomorrow" wording. */
  today: string;
}) {
  const { pending, pause, resume, skip, remove, payNow } = useRuleActions();
  const [editing, setEditing] = React.useState<RecurringRule | null>(null);
  // A new rule: the sheet open with no rule in it.
  const [creating, setCreating] = React.useState(false);
  // A suggestion taken up: the new rule's starting values.
  const [prefill, setPrefill] = React.useState<RulePrefill | null>(null);
  // Kept while the dialog animates shut, so its text does not flicker back to
  // placeholders on the way out.
  const [deleting, setDeleting] = React.useState<RecurringRule | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const active = rules.filter((rule) => rule.active);
  const paused = rules.filter((rule) => !rule.active);

  const sheet = (
    <RuleSheet
      open={editing !== null || creating}
      onOpenChange={(open) => {
        if (!open) {
          setEditing(null);
          setCreating(false);
          setPrefill(null);
        }
      }}
      rule={editing}
      prefill={prefill}
      accounts={accounts}
      categories={categories}
      today={today}
    />
  );

  const newButton = (
    <Button size="touch" onClick={() => setCreating(true)}>
      <Plus className="size-4" aria-hidden="true" />
      New recurring
    </Button>
  );

  // On the first list's heading, where Budgets and Accounts keep theirs. The
  // filled button is for the empty screen, where it is the one thing to do.
  const quietNewButton = (
    <HeadingButton icon={Plus} onClick={() => setCreating(true)}>
      New recurring
    </HeadingButton>
  );

  const offers = (
    <RecurringSuggestions
      suggestions={suggestions}
      accounts={accounts}
      categories={categories}
      onMake={(suggestion) => {
        setPrefill({
          type: suggestion.type,
          amount: BigInt(suggestion.amount),
          accountId: suggestion.accountId,
          categoryId: suggestion.categoryId,
          note: suggestion.label,
          frequency: suggestion.frequency,
          nextRunOn: suggestion.nextOn,
          anchorDay: suggestion.anchorDay,
        });
        setCreating(true);
      }}
    />
  );

  if (rules.length === 0) {
    return (
      <div className="space-y-2">
        {offers}
        <EmptyState
          icon={Repeat}
          title="No recurring records"
          description="Rent, salary, a subscription: set it up once and it is added on every due date, taken from the account you choose."
          action={newButton}
        />
        {sheet}
      </div>
    );
  }

  /*
   * Due soon is the next seven days, and it comes *out* of Active rather
   * than being repeated in it. A rule in two lists is a rule somebody pauses
   * twice and is surprised the second time.
   */
  const dueSoon = active.filter(
    (rule) => rule.dueOn && dayDifference(today, rule.dueOn) <= DUE_SOON_DAYS,
  );
  const dueSoonIds = new Set(dueSoon.map((rule) => rule.id));
  const later = active.filter((rule) => !dueSoonIds.has(rule.id));

  // Expenses only, per week, month and year, all cut from one yearly
  // figure so the three agree. See lib/recurring-summary.ts.
  const totals = deductionTotals(rules);

  return (
    <div className="space-y-2">
      {/* Expenses only: a salary is not a deduction, and adding it in would
          make a figure that is neither what goes out nor what is left. */}
      <HeroStat
        label="a month, repeating"
        value={<Amount value={totals.monthly} signDisplay="never" whole />}
        helper={`${totals.count} active ${
          totals.count === 1 ? "expense" : "expenses"
        }, ${
          dueSoon.length > 0
            ? `${dueSoon.length} due in the next 7 days`
            : "nothing due in the next 7 days"
        }`}
        split={
          <>
            <HeroSplit
              label="A week"
              value={<Amount value={totals.weekly} signDisplay="never" whole />}
            />
            <HeroSplit
              label="A year"
              value={<Amount value={totals.yearly} signDisplay="never" whole />}
            />
          </>
        }
      />

      {dueSoon.length > 0 ? (
        <RuleGroup
          title="Due soon"
          count={dueSoon.length}
          trailing={quietNewButton}
        >
          {dueSoon.map((rule) => (
            <RuleItem
              key={rule.id}
              rule={rule}
              pending={pending}
              onEdit={() => setEditing(rule)}
              onDelete={() => {
                setDeleting(rule);
                setDeleteOpen(true);
              }}
              onPause={() => void pause(rule)}
              onSkip={rule.dueOn ? () => void skip(rule) : undefined}
              onPayNow={rule.dueOn ? () => void payNow(rule) : undefined}
            />
          ))}
        </RuleGroup>
      ) : null}

      <RuleGroup
        title="Active"
        count={later.length}
        empty={
          dueSoon.length > 0
            ? "Nothing else is scheduled."
            : "Nothing is scheduled right now."
        }
        trailing={dueSoon.length > 0 ? undefined : quietNewButton}
      >
        {later.map((rule) => (
          <RuleItem
            key={rule.id}
            rule={rule}
            pending={pending}
            onEdit={() => setEditing(rule)}
            onDelete={() => {
              setDeleting(rule);
              setDeleteOpen(true);
            }}
            onPause={() => void pause(rule)}
            onSkip={rule.dueOn ? () => void skip(rule) : undefined}
          />
        ))}
      </RuleGroup>

      {/* After the rules themselves: an offer is not what this screen is for. */}
      {offers}

      {paused.length > 0 ? (
        <RuleGroup title="Paused" count={paused.length}>
          {paused.map((rule) => (
            <RuleItem
              key={rule.id}
              rule={rule}
              pending={pending}
              onEdit={() => setEditing(rule)}
              onDelete={() => {
                setDeleting(rule);
                setDeleteOpen(true);
              }}
              onResume={() => void resume(rule)}
            />
          ))}
        </RuleGroup>
      ) : null}

      {sheet}

      <DeleteRuleDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        name={deleting ? ruleTitle(deleting) : "this rule"}
        recordCount={deleting?.recordCount ?? 0}
        pending={pending}
        onConfirm={(deleteTransactions) => {
          const rule = deleting;
          if (!rule) return;

          setDeleteOpen(false);
          void remove(rule, deleteTransactions);
        }}
      />
    </div>
  );
}

function RuleGroup({
  title,
  count,
  empty,
  trailing,
  children,
}: {
  title: string;
  count: number;
  empty?: string;
  /** On the right of the heading: the screen's own action. */
  trailing?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Section title={title} count={count} trailing={trailing}>
      {count > 0 ? (
        <ListCard>{children}</ListCard>
      ) : empty ? (
        <EmptyNote>{empty}</EmptyNote>
      ) : null}
    </Section>
  );
}

function RuleItem({
  rule,
  pending,
  onEdit,
  onDelete,
  onPause,
  onResume,
  onSkip,
  onPayNow,
}: {
  rule: RecurringRule;
  pending: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onSkip?: () => void;
  /** Due soon only: record the next occurrence now. */
  onPayNow?: () => void;
}) {
  const title = ruleTitle(rule);
  // Money coming in is not paid, and neither is moving your own.
  const now = {
    income: { word: "Got it", name: "Got it" },
    transfer: { word: "Move", name: "Move now" },
    expense: { word: "Mark paid", name: "Mark paid" },
  }[rule.type];

  const edit: RowAction = { label: "Edit", icon: Pencil, onAction: onEdit };
  const remove: RowAction = {
    label: "Delete",
    icon: Trash2,
    tone: "destructive",
    onAction: onDelete,
  };
  const menu: RowAction[] = [edit];
  if (onPayNow) menu.push({ label: now.name, icon: Check, onAction: onPayNow });
  if (onSkip)
    menu.push({ label: "Skip next", icon: SkipForward, onAction: onSkip });
  if (onPause) menu.push({ label: "Pause", icon: Pause, onAction: onPause });
  if (onResume) menu.push({ label: "Resume", icon: Play, onAction: onResume });
  menu.push(remove);

  const amount = (
    <span
      className={cn(
        rule.type === "income" && "text-income",
        rule.type === "transfer" && "text-text-secondary",
        !rule.active && "text-text-secondary",
      )}
    >
      {rule.type === "income" ? "+" : ""}
      <Amount value={BigInt(rule.amount)} signDisplay="never" />
    </span>
  );

  return (
    <li className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <ListRow
          wrap
          wrapSubtitle
          pending={pending}
          href={`/recurring/${rule.id}`}
          leading={<DateTile day={rule.dueOn} dimmed={!rule.active} />}
          title={title}
          // The tile has the next date; what it cannot show is a rule that
          // has stopped.
          subtitle={`${describeSchedule(scheduleOf(rule))}, ${rule.accountName}${
            rule.active && !rule.dueOn ? ". Finished" : ""
          }`}
          trailing={onPayNow ? undefined : amount}
          swipeRight={edit}
          swipeLeft={remove}
          menu={menu}
        />
      </div>

      {/* The rest of what a rule can do is on its own page, one tap away. */}
      {onPayNow ? (
        <div className="flex shrink-0 flex-col items-end py-1.5 font-semibold">
          {amount}
          <Button
            variant="ghost"
            size="touch"
            className="bg-accent-soft text-accent mt-1 px-3"
            disabled={pending}
            onClick={onPayNow}
            aria-label={`${now.word}: ${title}`}
          >
            {now.word}
          </Button>
        </div>
      ) : null}
    </li>
  );
}
