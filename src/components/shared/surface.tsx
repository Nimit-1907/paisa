import { cn } from "@/lib/utils";

/**
 * The surfaces, in one file.
 *
 * A panel is a soft fill with no border; a list is rows on the page with a
 * hairline between them; nothing here casts a shadow, because nothing here
 * floats. A box has to earn its place: it says "these belong together".
 */

/** A panel: a soft fill, no border. */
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
    <Tag className={cn("bg-surface rounded-card", className)} {...rest}>
      {children}
    </Tag>
  );
}

/** A list on the page: hairlines between the rows, and no box around them. */
export function ListCard({
  as: Tag = "ul",
  className,
  children,
}: {
  /** `div` when its children are groups (a ledger's days), not rows. */
  as?: "ul" | "div";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tag className={cn("divide-hairline divide-y", className)}>{children}</Tag>
  );
}

/**
 * What a screen leads with.
 *
 * On the page itself, no box: the figure's size is what makes it the lead.
 * `flat` puts it on a panel, for a place that has one of these already.
 */
export function HeroCard({
  as: Tag = "section",
  flat = false,
  className,
  children,
  ...rest
}: {
  as?: "section" | "div" | "article";
  /** Drops the accent where another card on the screen has it instead. */
  flat?: boolean;
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag
      className={cn(flat ? "bg-surface rounded-hero p-4" : "py-1", className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}
