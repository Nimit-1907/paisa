"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Plus, Tags } from "@/components/icons";
import { toast } from "@/lib/toast";

import { reorderCategories } from "@/actions/categories";
import type { CategoryView } from "@/components/categories/types";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { Fold } from "@/components/shared/fold";
import { ReorderButton } from "@/components/shared/heading-button";
import { SectionHeader } from "@/components/shared/section-header";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { DragHandle, SortableList } from "@/components/shared/sortable-list";
import { Card } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import { CATEGORY_KINDS, type CategoryKind } from "@/lib/schemas/categories";
import { cn } from "@/lib/utils";
import { Tile } from "@/components/shared/tile";
import { lazySheet } from "@/components/shared/lazy-sheet";

const CategoryFormSheet = lazySheet(() =>
  import("@/components/categories/category-form-sheet").then(
    (file) => file.CategoryFormSheet,
  ),
);

const KIND_LABELS: Record<CategoryKind, string> = {
  expense: "Expense",
  income: "Income",
};

/**
 * The Categories screen.
 *
 * A grid to browse, a list to reorder. Dragging tiles around a wrapping grid
 * is fiddly with a thumb and impossible with a keyboard, so "Reorder" swaps
 * in a single-column list with handles and arrow-key support, then swaps back.
 */
export function CategoriesScreen({
  categories,
}: {
  categories: CategoryView[];
}) {
  const router = useRouter();
  const [kind, setKind] = React.useState<CategoryKind>("expense");
  const [reordering, setReordering] = React.useState(false);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CategoryView | undefined>();

  const ofKind = categories.filter((category) => category.kind === kind);
  const active = ofKind.filter((category) => !category.archived);
  const archived = ofKind.filter((category) => category.archived);

  function openAdd() {
    setEditing(undefined);
    setFormOpen(true);
  }

  function openEdit(category: CategoryView) {
    setEditing(category);
    setFormOpen(true);
  }

  async function handleReorder(ids: string[]) {
    // Only this kind's ids are sent, so the RPC renumbers only these rows and
    // the other tab keeps the sort_order it had. Numbers may repeat across
    // kinds, which is harmless: every list is filtered by kind first.
    const result = await reorderCategories({
      ids: [...ids, ...archived.map((category) => category.id)],
    });

    // Thrown rather than toasted: SortableList reports it through
    // onReorderError, so both failure paths end in one place.
    if (!result.ok) throw new Error(result.error);

    router.refresh();
  }

  return (
    <div className="space-y-2">
      <SegmentedControl
        label="Category kind"
        value={kind}
        onChange={(next) => {
          setKind(next);
          setReordering(false);
        }}
        options={CATEGORY_KINDS.map((value) => ({
          value,
          label: KIND_LABELS[value],
        }))}
      />

      {active.length === 0 ? (
        <EmptyState
          icon={Tags}
          title={`No ${KIND_LABELS[kind].toLowerCase()} categories`}
          description="Categories are how the analysis screen groups your spending. Add the ones you use."
          action={
            <Button size="touch" onClick={openAdd}>
              <Plus className="size-4" aria-hidden="true" />
              Add category
            </Button>
          }
        />
      ) : (
        <>
          <SectionHeader
            title={kind === "income" ? "Earned this month" : "Spent this month"}
            count={active.length}
            trailing={
              <ReorderButton on={reordering} onChange={setReordering} />
            }
          />

          {reordering ? (
            <SortableList
              items={active}
              getId={(category) => category.id}
              onReorder={(ids) => handleReorder(ids)}
              onReorderError={(error) => {
                toast.error(
                  error instanceof Error
                    ? error.message
                    : "Could not save the new order.",
                );
                router.refresh();
              }}
              className="panel rounded-card divide-hairline divide-y px-4 py-0.5"
              renderItem={(category, { handleProps, isDragging }) => (
                <div
                  className={cn(
                    "bg-background flex min-h-14 items-center gap-2",
                    isDragging && "bg-surface-muted",
                  )}
                >
                  <DragHandle {...handleProps} />
                  <CategoryBadge category={category} />
                  <span className="truncate font-semibold">
                    {category.name}
                  </span>
                </div>
              )}
            />
          ) : (
            <Card className="p-2">
              <ul className="grid grid-cols-3 gap-1 sm:grid-cols-5 lg:grid-cols-6">
                {active.map((category) => (
                  <li key={category.id}>
                    <CategoryTile
                      category={category}
                      onClick={() => openEdit(category)}
                    />
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={openAdd}
                    className={CATEGORY_TILE}
                  >
                    <span className="bg-surface-muted rounded-control flex size-11 items-center justify-center">
                      <Plus className="size-5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold">Add</span>
                  </button>
                </li>
              </ul>
            </Card>
          )}
        </>
      )}

      {archived.length > 0 ? (
        <Fold title="Archived" count={archived.length}>
          <Card className="p-2">
            <p className="text-text-secondary px-2 pt-1.5 pb-2 text-sm">
              Still shown on the records that use them, but not offered when you
              add something new.
            </p>
            <ul className="grid grid-cols-3 gap-1 sm:grid-cols-5 lg:grid-cols-6">
              {archived.map((category) => (
                <li key={category.id}>
                  <CategoryTile
                    category={{ ...category, monthTotal: null }}
                    onClick={() => openEdit(category)}
                  />
                </li>
              ))}
            </ul>
          </Card>
        </Fold>
      ) : null}

      <CategoryFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        kind={kind}
        category={editing}
        mergeTargets={
          editing
            ? categories.filter(
                (each) =>
                  each.kind === editing.kind &&
                  !each.archived &&
                  each.id !== editing.id,
              )
            : []
        }
      />
    </div>
  );
}

const CATEGORY_TILE =
  "hoverable:bg-surface active:bg-surface rounded-control flex h-full w-full flex-col items-center gap-1.5 px-0.5 py-2.5 transition-colors";

/** Its name, and what went under it this month where that is known. */
function CategoryTile({
  category,
  onClick,
}: {
  category: CategoryView;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className={CATEGORY_TILE}>
      <CategoryBadge category={category} size="lg" />
      {/* Two lines, hyphenated, rather than "Entertain…". */}
      <span className="line-clamp-2 w-full text-center text-sm font-semibold tracking-[-0.03em] break-words hyphens-auto">
        {category.name}
      </span>
      {/* Nothing when the totals could not be read: a dash would say "you
          spent nothing", which a failed query has not earned. */}
      {category.monthTotal === null ? null : (
        <span className="text-text-secondary w-full truncate text-center text-sm">
          <Amount
            value={BigInt(category.monthTotal)}
            signDisplay="never"
            whole
          />
        </span>
      )}
    </button>
  );
}

function CategoryBadge({
  category,
  size = "sm",
}: {
  category: CategoryView;
  size?: "sm" | "lg";
}) {
  return (
    <Tile
      tinted
      tint={category.tint}
      icon={category.icon}
      size={size === "lg" ? "lg" : "md"}
    />
  );
}
