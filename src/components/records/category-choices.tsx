"use client";

import { Card } from "@/components/shared/surface";
import { DynamicIcon } from "@/components/shared/dynamic-icon";
import type { CategoryOption } from "@/components/shared/entry-pickers";
import { CategoryPicker } from "@/components/shared/picker-button";
import { shownCategories, shownTints } from "@/lib/category-tints";
import { tintVar } from "@/lib/tokens";
import { cn } from "@/lib/utils";

/**
 * Category in one tap: the first seven, then All.
 *
 * In the person's own order from the Categories screen, and always the same
 * one. They used to move with the hour, the likely ones first, and a tile
 * that is somewhere else every time has to be read before it is tapped.
 *
 * One chosen from All takes the All tile's place, so what is selected is
 * always somewhere to be seen and none of the seven move for it.
 */
export function CategoryChoices({
  id,
  categories,
  value,
  onChange,
  invalid,
  shaking,
}: {
  id: string;
  categories: CategoryOption[];
  value: string;
  onChange: (id: string) => void;
  invalid?: boolean;
  shaking?: boolean;
}) {
  // Eight fit exactly, and an All that opens the same eight says nothing.
  const shown = shownCategories(categories);
  const all = shown.length < categories.length;
  const tints = shownTints(categories);

  return (
    <Card
      role="group"
      aria-label="Category"
      className={cn(
        "on-side:flex-none grid shrink-0 grow grid-cols-4 content-evenly gap-x-1 gap-y-2 px-1 py-2 [@media(max-height:700px)]:gap-y-0.5 [@media(max-height:700px)]:py-1",
        shaking && "shake",
      )}
    >
      {shown.map((category, index) => {
        const active = category.id === value;
        return (
          <button
            key={category.id}
            type="button"
            id={!all && index === 0 ? id : undefined}
            aria-pressed={active}
            onClick={() => onChange(category.id)}
            className={cn(
              "pressable flex min-w-0 flex-col items-center gap-1 text-sm",
              active ? "font-semibold" : "text-text-secondary",
            )}
          >
            <span
              className={cn(
                "flex size-11 items-center justify-center rounded-full",
                active
                  ? "bg-accent text-on-accent ring-accent ring-offset-background ring-2 ring-offset-2"
                  : "tile-tint",
                invalid && "ring-expense ring-2",
              )}
              style={
                active
                  ? undefined
                  : ({
                      "--tile": tintVar(tints.get(category.id)),
                    } as React.CSSProperties)
              }
            >
              <DynamicIcon name={category.icon} className="size-[22px]" />
            </span>
            <span className="max-w-full truncate">{category.name}</span>
          </button>
        );
      })}
      {all ? (
        <CategoryPicker
          id={id}
          look="tile"
          categories={categories}
          value={value}
          onChange={onChange}
          invalid={invalid}
          shownElsewhere={shown.some((category) => category.id === value)}
        />
      ) : null}
    </Card>
  );
}
