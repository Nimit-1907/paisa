"use client";

import * as React from "react";

import { LayoutGrid } from "@/components/icons";

import {
  type AccountOption,
  CategoryGrid,
  type CategoryOption,
} from "@/components/shared/entry-pickers";
import {
  ResponsiveSheet,
  SheetBody,
} from "@/components/shared/responsive-sheet";
import { DynamicIcon } from "@/components/shared/dynamic-icon";
import { TilePicker } from "@/components/shared/tile-picker";
import { PRESSABLE } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** A field with its label above, a pill, or the "All" tile of a strip. */
type PickerLook = "field" | "chip" | "tile" | "card";

/**
 * A labelled button that shows what was chosen and opens the choice.
 *
 * The Add Record screen's Account and Category (From and To for a
 * transfer): the reference's two side-by-side boxes. The grids they open
 * are the app's own tile pickers, in a sheet over the screen.
 */
export function PickerButton({
  id,
  label,
  chosen,
  invalid = false,
  required = false,
  look = "field",
  detail,
  onClick,
}: {
  id: string;
  label: string;
  chosen: { name: string; icon: string | null; tint: string | null } | null;
  invalid?: boolean;
  /** Marked with `*`, as every required field is; said as "required". */
  required?: boolean;
  look?: PickerLook;
  /** Under the name on a `card`: the balance, and what it becomes. */
  detail?: React.ReactNode;
  onClick: () => void;
}) {
  const labelId = `${id}-label`;
  // "Account: Cash", "Category: Choose": the label first, then what is
  // chosen, whichever way the button is drawn.
  const name = `${label}${required ? ", required" : ""}: ${chosen ? chosen.name : "Choose"}`;

  if (look === "chip") {
    return (
      <button
        type="button"
        id={id}
        aria-label={name}
        aria-haspopup="dialog"
        onClick={onClick}
        className={cn(
          PRESSABLE,
          "hoverable:bg-surface first:rounded-l-card last:rounded-r-card flex h-12 min-w-0 flex-auto [@media(max-height:700px)]:h-11 items-center justify-center gap-2 px-2 text-sm font-semibold",
          invalid && "ring-expense ring-2",
        )}
      >
        <DynamicIcon name={chosen?.icon} className="size-[18px] shrink-0" />
        <span className="truncate">{chosen ? chosen.name : label}</span>
      </button>
    );
  }

  if (look === "card") {
    return (
      <button
        type="button"
        id={id}
        aria-label={name}
        aria-describedby={detail ? `${id}-detail` : undefined}
        aria-haspopup="dialog"
        onClick={onClick}
        className={cn(
          PRESSABLE,
          "bg-surface hoverable:bg-surface-muted rounded-card flex min-h-[6.5rem] w-full min-w-0 flex-col justify-center p-3 text-left",
          invalid && "ring-expense ring-2",
        )}
      >
        <span className="text-text-secondary text-sm">{label}</span>
        {/* Two lines: accounts at one bank begin with the same words. */}
        <span className="line-clamp-2 w-full text-base leading-snug font-semibold break-words">
          {chosen ? chosen.name : "Choose"}
        </span>
        <span id={`${id}-detail`} className="flex w-full min-w-0 flex-col">
          {detail}
        </span>
      </button>
    );
  }

  if (look === "tile") {
    return (
      <button
        type="button"
        id={id}
        // Begins with the word that is drawn, so saying "All" finds it.
        aria-label={
          chosen ? `${chosen.name}. All categories` : `All categories. ${name}`
        }
        aria-haspopup="dialog"
        onClick={onClick}
        className="pressable flex min-w-0 flex-col items-center gap-0.5 text-sm"
      >
        <span
          className={cn(
            "flex size-11 items-center justify-center rounded-full",
            chosen
              ? "bg-accent text-on-accent ring-accent ring-offset-background ring-2 ring-offset-2"
              : "bg-surface-muted",
            invalid && "ring-expense ring-2",
          )}
        >
          {chosen ? (
            <DynamicIcon name={chosen.icon} className="size-[22px]" />
          ) : (
            <LayoutGrid className="size-[22px]" aria-hidden="true" />
          )}
        </span>
        <span
          className={cn(
            "max-w-full truncate",
            chosen ? "font-semibold" : "text-text-secondary",
          )}
        >
          {chosen ? chosen.name : "All"}
        </span>
      </button>
    );
  }

  return (
    <div className="min-w-0 space-y-1.5">
      <span
        id={labelId}
        aria-hidden="true"
        className="flex items-baseline gap-0.5 text-sm leading-none font-semibold"
      >
        {label}
        {required ? <span className="text-expense">*</span> : null}
      </span>
      <button
        type="button"
        id={id}
        aria-label={name}
        aria-haspopup="dialog"
        onClick={onClick}
        className={cn(
          PRESSABLE,
          "bg-surface hoverable:bg-surface-muted rounded-control flex h-12 w-full min-w-0 items-center gap-2 px-3 text-left text-sm font-semibold",
          "focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]",
          invalid && "ring-expense ring-2",
        )}
      >
        {chosen ? (
          <span className="min-w-0 flex-1 truncate">{chosen.name}</span>
        ) : (
          <span className="text-text-secondary min-w-0 flex-1 truncate pl-1 font-normal">
            Choose
          </span>
        )}
      </button>
    </div>
  );
}

/** Account (or From, or To): the button, and the sheet of account tiles. */
export function AccountPicker({
  id,
  label,
  accounts,
  value,
  onChange,
  invalid,
  look,
  detail,
}: {
  detail?: React.ReactNode;
  id: string;
  label: string;
  accounts: AccountOption[];
  value: string;
  onChange: (id: string) => void;
  invalid?: boolean;
  look?: PickerLook;
}) {
  const [open, setOpen] = React.useState(false);
  const chosen = accounts.find((account) => account.id === value) ?? null;

  return (
    <>
      <PickerButton
        id={id}
        label={label}
        chosen={chosen}
        invalid={invalid}
        required
        look={look}
        detail={detail}
        onClick={() => setOpen(true)}
      />
      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        title={label === "Account" ? "Choose an account" : `${label} account`}
      >
        <SheetBody>
          <TilePicker
            label={label}
            value={value || null}
            onChange={(next) => {
              onChange(next);
              setOpen(false);
            }}
            options={accounts.map((account) => ({
              id: account.id,
              name: account.name,
              icon: account.icon,
              tint: account.tint,
            }))}
          />
        </SheetBody>
      </ResponsiveSheet>
    </>
  );
}

/** Category: the button, and the sheet with the whole category grid. */
export function CategoryPicker({
  id,
  categories,
  value,
  onChange,
  hint,
  invalid,
  look,
  shownElsewhere = false,
}: {
  /** The chosen one is already drawn beside this button. */
  shownElsewhere?: boolean;
  id: string;
  categories: CategoryOption[];
  value: string;
  onChange: (id: string) => void;
  /** "Usually in the evening", when the usual ones are sorted first. */
  hint?: string;
  invalid?: boolean;
  look?: PickerLook;
}) {
  const [open, setOpen] = React.useState(false);
  const chosen = categories.find((category) => category.id === value) ?? null;

  return (
    <>
      <PickerButton
        id={id}
        label="Category"
        chosen={shownElsewhere ? null : chosen}
        invalid={invalid}
        required
        look={look}
        onClick={() => setOpen(true)}
      />
      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        title="Choose a category"
      >
        <SheetBody>
          <CategoryGrid
            categories={categories}
            value={value}
            fold={false}
            showLabel={false}
            hint={hint}
            onChange={(next) => {
              onChange(next);
              setOpen(false);
            }}
          />
        </SheetBody>
      </ResponsiveSheet>
    </>
  );
}
