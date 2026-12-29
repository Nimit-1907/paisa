"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Loader2 } from "@/components/icons";
import { toast } from "@/lib/toast";

import { mergeCategories } from "@/actions/categories";
import type { CategoryView } from "@/components/categories/types";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { TilePicker } from "@/components/shared/tile-picker";
import { Button } from "@/components/ui/button";

/**
 * Merge one category into another.
 *
 * What moves is said before anything does: the records, any recurring
 * rules and budgets, and that the category itself goes. It cannot be
 * undone, which is why it asks for the target and then names it on the
 * button rather than offering a one-tap merge.
 */
export function MergeCategorySheet({
  open,
  onOpenChange,
  category,
  targets,
  onMerged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: CategoryView;
  /** Open categories of the same kind, this one left out. */
  targets: CategoryView[];
  /** After a merge: the edit sheet closes too. */
  onMerged: () => void;
}) {
  const router = useRouter();
  const [intoId, setIntoId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (open) setIntoId(null);
  }, [open]);

  const into = targets.find((each) => each.id === intoId);
  const count = category.transactionCount;

  async function merge() {
    if (!into) return;
    setSaving(true);
    try {
      const result = await mergeCategories({
        fromId: category.id,
        intoId: into.id,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const moved = result.data.records;
      toast.success(
        `${category.name} merged into ${into.name}${
          moved > 0
            ? `: ${moved === 1 ? "1 record" : `${moved} records`} moved`
            : ""
        }.`,
      );
      onOpenChange(false);
      onMerged();
      router.refresh();
    } catch (thrown) {
      console.error("[categories]", thrown);
      toast.error("Could not merge. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Merge ${category.name}`}
      description={`${
        count > 0
          ? `Its ${count === 1 ? "record" : `${count} records`}, `
          : "Its "
      }recurring rules and budgets move to the category you pick, and ${category.name} is removed. This cannot be undone.`}
    >
      <SheetBody>
        {targets.length > 0 ? (
          <TilePicker
            tinted
            label="Merge into"
            value={intoId}
            onChange={setIntoId}
            options={targets.map((each) => ({
              id: each.id,
              name: each.name,
              icon: each.icon,
              tint: each.tint,
            }))}
          />
        ) : (
          <p className="text-text-secondary text-sm">
            There is no other open category of this kind to merge into.
          </p>
        )}
      </SheetBody>
      <SheetFooter>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          disabled={saving}
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button
          size="main"
          className="flex-1"
          disabled={!into || saving}
          onClick={() => void merge()}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          {into ? `Merge into ${into.name}` : "Merge"}
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
