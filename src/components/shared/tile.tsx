import { DynamicIcon } from "@/components/shared/dynamic-icon";
import { tintVar } from "@/lib/tokens";
import { cn } from "@/lib/utils";

/** What a tile sits on unless a screen asks for its tint. */
const NEUTRAL = "bg-surface-muted";

const SIZES = {
  sm: { box: "size-8 rounded-[10px]", icon: "size-4" },
  md: { box: "size-10 rounded-control", icon: "size-5" },
  lg: { box: "size-11 rounded-control", icon: "size-5" },
} as const;

/**
 * The icon tile beside an account, a category or a record.
 *
 * A category is painted in its own colour. Accounts, transfers and the rest
 * stay neutral, so colour always means a category.
 *
 * Decorative, the name is always written beside it.
 */
export function Tile({
  icon,
  tint,
  tinted = false,
  size = "md",
  className,
  children,
}: {
  /** The stored colour. Painted only with `tinted`. */
  tint?: string | null;
  /**
   * Wherever a category appears: the same few come back every day, and the
   * colour is how they are found.
   */
  tinted?: boolean;
  icon: string | null;
  size?: keyof typeof SIZES;
  className?: string;
  /** A badge pinned to the tile, the tick on a selected category. */
  children?: React.ReactNode;
}) {
  const sizes = SIZES[size];

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-center justify-center",
        sizes.box,
        tinted ? "tile-tint" : cn("text-text", NEUTRAL),
        className,
      )}
      style={
        tinted
          ? ({ "--tile": tintVar(tint) } as React.CSSProperties)
          : undefined
      }
    >
      <DynamicIcon name={icon} className={sizes.icon} />
      {children}
    </span>
  );
}
