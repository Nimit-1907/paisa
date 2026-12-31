import { cn } from "@/lib/utils";

/**
 * The surfaces, in one file: white cards on the soft page (`PageShell`),
 * one card a group. Nothing here casts a shadow, because nothing here
 * floats.
 */

/** A card. What is filled with `bg-surface` inside it is a shade darker. */
export function Card({
  as: Tag = "div",
  className,
  children,
  ...rest
}: {
  as?: "div" | "section" | "ul" | "li" | "article";
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn("panel rounded-card", className)} {...rest}>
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
    <Tag
      className={cn(
        "panel rounded-card divide-hairline divide-y px-4 row-edges",
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
