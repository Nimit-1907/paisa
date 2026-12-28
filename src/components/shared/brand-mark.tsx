import { cn } from "@/lib/utils";

/**
 * The mark: a stem and a coin that together read as a P.
 *
 * Drawn from tokens, so it follows the theme. The manifest icons, the OG
 * image and the splash draw the same shapes with the hex written out,
 * because none of them can read a variable.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-9 shrink-0", className)}
    >
      <rect width="32" height="32" rx="10" fill="var(--accent)" />
      <rect
        x="8.5"
        y="7"
        width="5"
        height="18"
        rx="2.5"
        fill="var(--on-accent)"
      />
      <circle cx="19" cy="13" r="6" fill="var(--on-accent)" />
      <circle cx="19" cy="13" r="2.2" fill="var(--accent)" />
    </svg>
  );
}
