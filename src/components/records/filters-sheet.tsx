"use client";

import * as React from "react";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { CheckSquare, Search } from "@/components/icons";

import { useCurrency } from "@/components/profile-provider";
import { DateRangeField } from "@/components/shared/date-picker";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { TagChips } from "@/components/shared/tag-chips";
import { TilePicker } from "@/components/shared/tile-picker";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import type {
  AccountOption,
  CategoryOption,
} from "@/components/records/record-sheet";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/shared/amount-input";
import { Label } from "@/components/ui/label";
import { useClearFilters } from "@/components/records/use-clear-filters";
import { closeThen } from "@/hooks/use-back-layer";
import { rangePresets } from "@/lib/filter-dates";
import type { TransactionFilters } from "@/lib/schemas/transactions";

/**
 * Search and filters.
 *
 * Everything lives in the URL, so a filtered view can be shared, reloaded and
 * navigated back out of. The server reads the same parameters, which keeps
 * the list and the chips from ever disagreeing.
 */
export function FiltersSheet({
  open,
  onOpenChange,
  accounts,
  categories,
  filters,
  today,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountOption[];
  categories: CategoryOption[];
  filters: TransactionFilters;
  /** Today where the user is, `yyyy-mm-dd`. */
  today: string;
  /** Starts picking several records; left out when there are none. */
  onSelect?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const currency = useCurrency();
  const clearFilters = useClearFilters();

  const [search, setSearch] = React.useState("");
  const [accountIds, setAccountIds] = React.useState<string[]>([]);
  const [categoryIds, setCategoryIds] = React.useState<string[]>([]);
  const [tagNames, setTagNames] = React.useState<string[]>([]);
  // Every tag used, as the Add Record sheet already loads them.
  const allTags = useRecordSheet().sheetData?.tagNames ?? [];
  const [minAmount, setMinAmount] = React.useState("");
  const [maxAmount, setMaxAmount] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [worth, setWorth] = React.useState<"" | "worth" | "regret">("");

  React.useEffect(() => {
    if (!open) return;

    setSearch(filters.search ?? "");
    setAccountIds(filters.accountIds ?? []);
    setCategoryIds(filters.categoryIds ?? []);
    setTagNames(filters.tagNames ?? []);
    setMinAmount(filters.minAmount ?? "");
    setMaxAmount(filters.maxAmount ?? "");
    setFrom(filters.from ?? "");
    setTo(filters.to ?? "");
    setWorth(filters.worth ?? "");
  }, [open, filters]);

  // Chosen in the totals above the list, not here.
  const type = filters.types?.[0];
  const categoryGroups = (
    [
      { kind: "expense", label: "Spending categories" },
      { kind: "income", label: "Income categories" },
    ] as const
  )
    .filter((group) => !type || type === group.kind)
    .map((group) => ({
      ...group,
      // One kind on its own needs no qualifier.
      label: type ? "Categories" : group.label,
      options: categories.filter((category) => category.kind === group.kind),
    }))
    .filter((group) => group.options.length > 0);

  function toggle<T>(list: T[], value: T): T[] {
    return list.includes(value)
      ? list.filter((item) => item !== value)
      : [...list, value];
  }

  function apply() {
    const next = new URLSearchParams(params.toString());

    const set = (key: string, value: string | string[] | undefined) => {
      const text = Array.isArray(value) ? value.join(",") : value;
      if (text) next.set(key, text);
      else next.delete(key);
    };

    set("q", search.trim());
    set("account", accountIds);
    set("category", categoryIds);
    set("tag", tagNames);
    set("min", minAmount.trim());
    set("max", maxAmount.trim());
    set("from", from);
    set("to", to);
    set("worth", worth);

    closeThen(
      () => onOpenChange(false),
      () => router.replace(`${pathname}?${next.toString()}`, { scroll: false }),
    );
  }

  function clearAll() {
    closeThen(() => onOpenChange(false), clearFilters);
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Filter"
      description="Dates show that range instead of the month."
    >
      <SheetBody>
        {onSelect ? (
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onSelect();
            }}
            className="bg-surface rounded-control pressable flex min-h-[60px] w-full items-center gap-3 px-3.5 text-left"
          >
            <CheckSquare
              className="text-accent size-[22px] shrink-0"
              aria-hidden="true"
            />
            <span>
              <span className="block font-semibold">
                Select several records
              </span>
              <span className="text-text-secondary block text-sm">
                Or hold any record in the list
              </span>
            </span>
          </button>
        ) : null}

        <FormRow id="filter-search" label="Note contains">
          {(props) => (
            <div className="relative">
              <Search
                className="text-text-secondary pointer-events-none absolute inset-y-0 left-3 my-auto size-4"
                aria-hidden="true"
              />
              <Input
                {...props}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="swiggy, petrol, rent…"
                className="pl-9"
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    apply();
                  }
                }}
              />
            </div>
          )}
        </FormRow>

        <div className="space-y-1.5">
          <Label>Worth it?</Label>
          <SegmentedControl
            label="Worth it?"
            value={worth || "all"}
            onChange={(next) =>
              setWorth(next === "all" ? "" : (next as "worth" | "regret"))
            }
            options={[
              { value: "all", label: "All" },
              { value: "worth", label: "Worth it" },
              { value: "regret", label: "Regretted" },
            ]}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Accounts</Label>
          <TilePicker
            label="Accounts"
            multiple
            value={accountIds}
            onChange={(id) => setAccountIds(toggle(accountIds, id))}
            options={accounts.map((account) => ({
              id: account.id,
              name: account.name,
              icon: account.icon,
              tint: account.tint,
            }))}
          />
        </div>

        {/*
          Only the categories the chosen type can have: with Expense, Salary
          was on offer, and a filter that can only ever be empty is a trap.
          With All, spending and income are two labelled grids, so the two
          "Gifts" and the two "Others" can be told apart. A transfer has no
          category, so with Transfer there is no grid.
        */}
        {categoryGroups.map((group) => (
          <div key={group.kind} className="space-y-1.5">
            <Label>{group.label}</Label>
            {/* The same grid the add sheet uses. Forty category names in a
                wrapping row is a wall of text; the tiles are how people
                actually find the one they want. */}
            <TilePicker
              label={group.label}
              multiple
              tinted
              value={categoryIds}
              onChange={(id) => setCategoryIds(toggle(categoryIds, id))}
              options={group.options.map((category) => ({
                id: category.id,
                name: category.name,
                icon: category.icon,
                tint: category.tint,
              }))}
            />
          </div>
        ))}

        {allTags.length > 0 ? (
          <div className="space-y-1.5">
            <Label>Tags</Label>
            <TagChips
              label="Tags"
              // A tag in the link that is not in the list (made since the
              // sheet loaded) is still shown, so it can be taken off.
              names={[
                ...allTags,
                ...tagNames.filter((name) => !allTags.includes(name)),
              ]}
              isOn={(name) => tagNames.includes(name)}
              onToggle={(name) => setTagNames(toggle(tagNames, name))}
            />
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <FormRow id="filter-min" label={`Min (${currency.symbol})`}>
            {(props) => (
              <AmountInput
                {...props}
                value={minAmount}
                onChange={setMinAmount}
                showSymbol={false}
                placeholder="Any"
              />
            )}
          </FormRow>

          <FormRow id="filter-max" label={`Max (${currency.symbol})`}>
            {(props) => (
              <AmountInput
                {...props}
                value={maxAmount}
                onChange={setMaxAmount}
                showSymbol={false}
                placeholder="Any"
              />
            )}
          </FormRow>
        </div>

        <div className="space-y-1.5">
          <Label id="filter-dates-label">Dates</Label>
          {/* The same presets and From and To pickers as Analysis and
              Export. A second tap on the active preset clears it, so the
              pills are not a one-way door into a date range.
              rubric:allow COR-BUG DateRangeField bounds From by To and To by From itself (approved by the user) */}
          <DateRangeField
            id="filter"
            aria-labelledby="filter-dates-label"
            from={from}
            to={to}
            presets={rangePresets(today)}
            max={today}
            clearable
            placeholder="Any"
            onChange={(next) => {
              setFrom(next.from);
              setTo(next.to);
            }}
          />
        </div>
      </SheetBody>

      <SheetFooter className="flex-row gap-2.5">
        <Button variant="secondary" size="main" onClick={clearAll}>
          Clear
        </Button>
        <Button size="main" className="flex-1" onClick={apply}>
          Show results
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
