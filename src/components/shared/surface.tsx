import { cn } from "@/lib/utils";

/**
 * The surfaces, in one file: white cards on the soft page (`PageShell`),
 * one card a group. Nothing here casts a shadow, because nothing here
 * floats.
 */

/**
 * The look of a card, for the few elements that cannot be a `Card`: a link, a
 * row that folds, a list that is sorted. Anything else is a `Card`.
 */
export const CARD = "panel rounded-card";

/** The same, for a card of rows. */
export const LIST_CARD = `${CARD} divide-hairline divide-y px-4`;

/** A card. What is filled with `bg-surface` inside it is a shade darker. */
export function Card({
  as: Tag = "div",
  className,
  children,
  ...rest
}: {
  as?: "div" | "section" | "ul" | "ol" | "li" | "article";
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn(CARD, className)} {...rest}>
      {children}
    </Tag>
  );
}

/** A card of rows, with a hairline between them. */
export function ListCard({
  as: Tag = "ul",
  className,
  children,
  ...rest
}: {
  /** `div` when its children are groups or a sortable list, not rows. */
  as?: "ul" | "div" | "dl";
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn(LIST_CARD, "row-edges", className)} {...rest}>
      {children}
    </Tag>
  );
}
