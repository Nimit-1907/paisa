import { DynamicIcon } from "@/components/shared/dynamic-icon";
import { cn } from "@/lib/utils";

/** What every tile sits on. The stored tint is kept, and no longer painted. */
const NEUTRAL = "bg-surface-muted";

const SIZES = {
  sm: { box: "size-8 rounded-[10px]", icon: "size-4" },
  md: { box: "size-10 rounded-control", icon: "size-5" },
  lg: { box: "size-11 rounded-control", icon: "size-5" },
} as const;

/**
 * The icon tile beside an account, a category or a record.
 *
 * Neutral on purpose: sixteen tints down a list said nothing the icon did
 * not, and colour now only ever says how the money is doing.
 *
 * Decorative, the name is always written beside it.
 */
export function Tile({
  icon,
  size = "md",
  className,
  children,
}: {
  /** Still passed and stored, no longer painted: tiles are neutral. */
  tint?: string | null;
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
        "text-text relative flex shrink-0 items-center justify-center",
        sizes.box,
        NEUTRAL,
        className,
      )}
    >
      <DynamicIcon name={icon} className={sizes.icon} />
      {children}
    </span>
  );
}
