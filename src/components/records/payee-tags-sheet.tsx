"use client";

import * as React from "react";
import { Check, Plus, Tag } from "@/components/icons";

import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { TagChips } from "@/components/shared/tag-chips";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import type { TransactionType } from "@/lib/schemas/transactions";
import { PRESSABLE } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** The most tags a record carries, as the database allows. */
const MAX_TAGS = 10;

/**
 * The button that opens the payee and tags. It says that something is in
 * there, not what: three buttons share a 360px row.
 */
export function DetailsButton({
  payee,
  tags,
  onOpen,
}: {
  payee: string;
  tags: string[];
  onOpen: () => void;
}) {
  const summary = [payee.trim(), ...tags].filter(Boolean).join(", ");
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={
        summary ? `Details added: ${summary}` : "Details: payee and tags"
      }
      onClick={onOpen}
      className={cn(
        "first:rounded-l-card last:rounded-r-card pressable flex h-12 shrink-0 grow [@media(max-height:700px)]:h-11 items-center justify-center gap-2 px-2 text-sm font-semibold",
        summary ? "bg-accent-soft text-accent" : "hoverable:bg-surface",
      )}
    >
      <Tag className="size-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{summary ? "Details added" : "Details"}</span>
    </button>
  );
}

/**
 * Who was paid, and the tags a record carries.
 *
 * The payee is suggested from earlier ones as you type. Tags are chosen from
 * the ones already used or typed new; a trip or a project that spans
 * categories is what they are for.
 */
export function PayeeTagsSheet({
  open,
  onOpenChange,
  payee,
  tags,
  payeeHints,
  tagNames,
  type,
  onDone,
}: {
  /** A transfer pays nobody, so it has tags and no payee. */
  type: TransactionType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payee: string;
  tags: string[];
  payeeHints: string[];
  /** Every tag used before, for one-tap picking. */
  tagNames: string[];
  onDone: (next: { payee: string; tags: string[] }) => void;
}) {
  const [draftPayee, setDraftPayee] = React.useState(payee);
  const [draftTags, setDraftTags] = React.useState<string[]>(tags);
  const [newTag, setNewTag] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    setDraftPayee(payee);
    setDraftTags(tags);
    setNewTag("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const typed = draftPayee.trim().toLowerCase();
  const payeeMatches = typed
    ? payeeHints
        .filter(
          (hint) =>
            hint.toLowerCase().includes(typed) && hint.toLowerCase() !== typed,
        )
        .slice(0, 6)
    : payeeHints.slice(0, 6);

  const has = (name: string) =>
    draftTags.some((tag) => tag.toLowerCase() === name.toLowerCase());
  const full = draftTags.length >= MAX_TAGS;

  function toggle(name: string) {
    setDraftTags((current) =>
      current.some((tag) => tag.toLowerCase() === name.toLowerCase())
        ? current.filter((tag) => tag.toLowerCase() !== name.toLowerCase())
        : current.length >= MAX_TAGS
          ? current
          : [...current, name],
    );
  }

  function addTyped() {
    const name = newTag.trim().slice(0, 30);
    if (!name || has(name) || full) return;
    setDraftTags((current) => [...current, name]);
    setNewTag("");
  }

  // Tags already on the record first, then the rest used before.
  const offered = [...draftTags, ...tagNames.filter((name) => !has(name))];

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={type === "transfer" ? "Tags" : "Payee and tags"}
      description={
        type === "transfer"
          ? "Anything this belongs to across categories."
          : type === "income"
            ? "Who paid you, and anything this belongs to across categories."
            : "Who was paid, and anything this belongs to across categories."
      }
    >
      <SheetBody>
        {type === "transfer" ? null : (
          <FormRow
            id="record-payee"
            label={type === "income" ? "Received from" : "Paid to"}
          >
            {(props) => (
              <div className="space-y-2">
                <Input
                  {...props}
                  value={draftPayee}
                  onChange={(event) => setDraftPayee(event.target.value)}
                  placeholder={
                    type === "income"
                      ? "Employer, client…"
                      : "Swiggy, landlord…"
                  }
                  maxLength={80}
                  autoComplete="off"
                />
                {payeeMatches.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {payeeMatches.map((hint) => (
                      <button
                        key={hint}
                        type="button"
                        onClick={() => setDraftPayee(hint)}
                        className={cn(
                          PRESSABLE,
                          "bg-surface-muted hoverable:bg-hairline h-11 max-w-[16rem] truncate rounded-full px-3.5 text-sm",
                        )}
                      >
                        {hint}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </FormRow>
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium">Tags</p>
          <TagChips
            label="Tags"
            names={offered}
            isOn={has}
            onToggle={toggle}
            full={full}
          />
          <div className="flex gap-2">
            <Input
              aria-label="New tag"
              value={newTag}
              // A filter link lists tags with commas between them.
              onChange={(event) =>
                setNewTag(event.target.value.replaceAll(",", ""))
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addTyped();
                }
              }}
              placeholder="goa-trip, work…"
              maxLength={30}
              autoComplete="off"
              disabled={full}
            />
            <Button
              variant="outline"
              size="touch"
              onClick={addTyped}
              disabled={!newTag.trim() || full}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add tag
            </Button>
          </div>
          {full ? (
            <p className="text-text-secondary text-sm">
              Ten tags is the most a record carries.
            </p>
          ) : null}
        </div>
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
          onClick={() => {
            // A tag typed but not added yet is meant too.
            const typed = newTag.trim().slice(0, 30);
            const finalTags =
              typed && !has(typed) && !full ? [...draftTags, typed] : draftTags;
            onDone({ payee: draftPayee.trim(), tags: finalTags });
            onOpenChange(false);
          }}
        >
          <Check className="size-4" aria-hidden="true" />
          Use these
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
