"use client";

import * as React from "react";

import Link from "next/link";

import {
  CalendarDays,
  Check,
  CalendarRange,
  EllipsisVertical,
  type Icon,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  SkipForward,
  Trash2,
} from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroSplit, HeroStat } from "@/components/shared/hero-stat";
import { SectionHeader } from "@/components/shared/section-header";
import { DeleteRuleDialog } from "@/components/recurring/delete-rule-dialog";
import { DateTile } from "@/components/shared/date-tile";
import { ListCard } from "@/components/shared/surface";
import { type RulePrefill, RuleSheet } from "@/components/recurring/rule-sheet";
import { RecurringSuggestions } from "@/components/recurring/recurring-suggestions";
import type { SuggestedRule } from "@/lib/recurring-suggest";
import { useRuleActions } from "@/components/recurring/use-rule-actions";
import type {
  AccountOption,
  CategoryOption,
} from "@/components/shared/entry-pickers";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DUE_SOON_DAYS } from "@/lib/due-soon";
import { describeSchedule } from "@/lib/recurrence";
import {
  type RecurringRule,
  ruleTitle,
  scheduleOf,
} from "@/lib/recurring-rule";
import { dayDifference } from "@/lib/recurrence";
import { deductionTotals } from "@/lib/recurring-summary";
import { cn } from "@/lib/utils";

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
    <Button
      variant="ghost"
      size="touch"
      className="px-3"
      onClick={() => setCreating(true)}
    >
      <Plus className="size-4" aria-hidden="true" />
      New recurring
    </Button>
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
      <div className="space-y-6">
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
    <div className="space-y-6">
      {/*
        What repeating expenses take, in the three spans people budget in.

        The month leads, because it is the span the rest of the app is
        built around; the week and the year sit under it. Expenses only:
        a salary is not a deduction, and folding it in would make a figure
        that is neither what goes out nor what is left.
      */}
      <HeroStat
        label="A month, recurring"
        value={<Amount value={totals.monthly} signDisplay="never" whole />}
        helper={`${totals.count} active ${
          totals.count === 1 ? "expense" : "expenses"
        } · ${
          dueSoon.length > 0
            ? `${dueSoon.length} due in the next 7 days`
            : "nothing due in the next 7 days"
        }`}
        split={
          <>
            <HeroSplit
              icon={<CalendarDays className="size-3.5" aria-hidden="true" />}
              tint="bg-surface-muted"
              label="Per week"
              value={<Amount value={totals.weekly} signDisplay="never" whole />}
            />
            <HeroSplit
              icon={<CalendarRange className="size-3.5" aria-hidden="true" />}
              tint="bg-surface-muted"
              label="Per year"
              value={<Amount value={totals.yearly} signDisplay="never" whole />}
            />
          </>
        }
      />

      {dueSoon.length > 0 ? (
        <Section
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
        </Section>
      ) : null}

      <Section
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
      </Section>

      {/* After the rules themselves: an offer is not what this screen is for. */}
      {offers}

      {paused.length > 0 ? (
        <Section title="Paused" count={paused.length}>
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
        </Section>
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

function Section({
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
    <section aria-label={title}>
      <SectionHeader
        className="mb-1.5 min-h-11 items-center"
        title={title}
        count={count}
        trailing={trailing}
      />

      {count === 0 ? (
        empty ? (
          <p className="text-text-secondary bg-surface rounded-card border border-dashed px-4 py-6 text-center text-sm">
            {empty}
          </p>
        ) : null
      ) : (
        <ListCard>{children}</ListCard>
      )}
    </section>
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

  return (
    <li className="flex items-stretch">
      <Link
        href={`/recurring/${rule.id}`}
        className="hoverable:bg-surface-muted flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 transition-colors"
      >
        <DateTile day={rule.dueOn} dimmed={!rule.active} />

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{title}</span>
          {/* Two short lines rather than one cut off: beside an amount and
              Pay there is no room for both at 360px. */}
          <span className="text-text-secondary block text-sm">
            {describeSchedule(scheduleOf(rule))}
          </span>
          <span className="text-text-secondary block truncate text-sm">
            {rule.accountName}
          </span>
          {/* Only when the tile cannot say it. The date tile carries the
              next occurrence, so "Next on Thu, 3 Dec" beside a tile reading
              "3 DEC" is the same fact twice; what it cannot show is a rule
              that has stopped. */}
          {rule.active && rule.dueOn ? null : (
            <span className="text-text-secondary block truncate text-sm">
              {rule.active ? "Finished" : "Paused"}
            </span>
          )}
        </span>

        <span
          className={cn(
            "amount shrink-0 text-right text-sm font-semibold",
            rule.type === "income" && "text-income",
            rule.type === "transfer" && "text-transfer",
            !rule.active && "text-text-secondary",
          )}
        >
          {rule.type === "income" ? "+" : rule.type === "expense" ? "−" : ""}
          <Amount value={BigInt(rule.amount)} signDisplay="never" />
        </span>
      </Link>

      {/* The visible route; the menu below has it too. */}
      {onPayNow ? (
        <Button
          variant="outline"
          size="touch"
          className="my-auto ml-2 shrink-0 px-3"
          disabled={pending}
          onClick={onPayNow}
          aria-label={`Pay now: ${title}`}
        >
          {/* Short, so the rule's name keeps its room at 360px; the
              accessible name says the whole thing. */}
          Pay
        </Button>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-touch"
            className="my-auto shrink-0"
            aria-label={`Actions for ${title}`}
            disabled={pending}
          >
            <EllipsisVertical className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-56">
          <MenuItem icon={Pencil} label="Edit" onSelect={onEdit} />

          {onPayNow ? (
            <MenuItem icon={Check} label="Pay now" onSelect={onPayNow} />
          ) : null}

          {onSkip ? (
            <MenuItem
              icon={SkipForward}
              label="Skip next occurrence"
              onSelect={onSkip}
            />
          ) : null}

          {onPause ? (
            <MenuItem icon={Pause} label="Pause" onSelect={onPause} />
          ) : null}

          {onResume ? (
            <MenuItem icon={Play} label="Resume" onSelect={onResume} />
          ) : null}

          <DropdownMenuSeparator />

          <MenuItem
            icon={Trash2}
            label="Delete"
            onSelect={onDelete}
            variant="destructive"
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** A menu row with a thumb-sized target (CLAUDE.md: >= 44px). */
function MenuItem({
  icon: Icon,
  label,
  onSelect,
  variant,
}: {
  icon: Icon;
  label: string;
  onSelect: () => void;
  variant?: "default" | "destructive";
}) {
  return (
    <DropdownMenuItem
      variant={variant}
      onSelect={onSelect}
      className="min-h-11 gap-2 px-2"
    >
      <Icon className="size-4" aria-hidden="true" />
      {label}
    </DropdownMenuItem>
  );
}
