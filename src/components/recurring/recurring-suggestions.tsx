"use client";

import * as React from "react";

import { toast } from "@/lib/toast";

import { dismissRecurringSuggestion } from "@/actions/recurring";
import { Amount } from "@/components/shared/amount";
import type {
  AccountOption,
  CategoryOption,
} from "@/components/shared/entry-pickers";
import { Section } from "@/components/shared/section";
import { ListCard } from "@/components/shared/surface";
import { Tile } from "@/components/shared/tile";
import { Button } from "@/components/ui/button";
import type { SuggestedRule } from "@/lib/recurring-suggest";
import { dayLabel } from "@/lib/relative-day";
import { cn } from "@/lib/utils";

const SHOWN = 3;

/**
 * "Looks like it repeats": records added by hand on a steady rhythm, each
 * offered as a rule. Make it recurring opens the rule sheet filled in;
 * Not a repeat puts it away for good.
 */
export function RecurringSuggestions({
  suggestions,
  accounts,
  categories,
  onMake,
}: {
  suggestions: SuggestedRule[];
  accounts: AccountOption[];
  categories: CategoryOption[];
  onMake: (suggestion: SuggestedRule) => void;
}) {
  // Hidden at once on Not a repeat; back if the server says no.
  const [hidden, setHidden] = React.useState<Set<string>>(new Set());
  // Three at a time: each is two buttons tall, and the rules themselves
  // are what this screen is for. Putting one away brings the next.
  const shown = suggestions
    .filter((each) => !hidden.has(each.key))
    .slice(0, SHOWN);
  if (shown.length === 0) return null;

  async function dismiss(key: string) {
    setHidden((current) => new Set(current).add(key));
    try {
      const result = await dismissRecurringSuggestion({ key });
      if (result.ok) return;
      toast.error(result.error);
    } catch (thrown) {
      console.error("[recurring]", thrown);
      toast.error("Could not dismiss that. Check your connection.");
    }
    setHidden((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
  }

  return (
    <Section title="Looks like it repeats" count={shown.length}>
      <ListCard>
        {shown.map((suggestion) => {
          const category = categories.find(
            (each) => each.id === suggestion.categoryId,
          );
          const account = accounts.find(
            (each) => each.id === suggestion.accountId,
          );
          const income = suggestion.type === "income";
          return (
            <li key={suggestion.key} className="space-y-2.5 py-3">
              <div className="flex gap-3">
                <Tile
                  tinted
                  tint={category?.tint}
                  icon={category?.icon ?? null}
                />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline justify-between gap-3 font-semibold">
                    <span className="line-clamp-2 leading-snug break-words">
                      {suggestion.label}
                    </span>
                    <span className={cn("shrink-0", income && "text-income")}>
                      {income ? "+" : ""}
                      <Amount
                        value={BigInt(suggestion.amount)}
                        signDisplay="never"
                      />
                    </span>
                  </p>
                  <p className="text-text-secondary text-sm">
                    {suggestion.frequency === "weekly" ? "Weekly" : "Monthly"},
                    added {suggestion.seen} times
                    {account
                      ? ` ${income ? "to" : "from"} ${account.name}`
                      : ""}
                    . Next would be {dayLabel(suggestion.nextOn)}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  // Quiet, not filled: up to three of these are on screen.
                  variant="secondary"
                  size="touch"
                  className="flex-1"
                  onClick={() => onMake(suggestion)}
                >
                  Make it recurring
                </Button>
                <Button
                  variant="ghost"
                  size="touch"
                  className="text-text-secondary px-3"
                  onClick={() => void dismiss(suggestion.key)}
                >
                  Not a repeat
                </Button>
              </div>
            </li>
          );
        })}
      </ListCard>
    </Section>
  );
}
