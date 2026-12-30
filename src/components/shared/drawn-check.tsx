import { cn } from "@/lib/utils";

/**
 * Done: a circle closes and the tick draws itself.
 *
 * It takes the colour of its text and is decorative, so words or a label say
 * the same beside it. `still` is for one that was already done.
 */
export function DrawnCheck({
  still = false,
  className,
}: {
  still?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("size-5 shrink-0", className)}
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        pathLength={1}
        transform="rotate(-90 12 12)"
        className={still ? undefined : "draw"}
      />
      <path
        d="m7.5 12.5 3 3 6-6.5"
        pathLength={1}
        className={still ? undefined : "draw draw-after"}
      />
    </svg>
  );
}
