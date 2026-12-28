import { cn } from "@/lib/utils";

/**
 * The mark: a stem and a coin that together read as a P.
 *
 * One drawing for every place it appears. `scale` shrinks it towards the
 * centre, for an Android icon that is cropped to the launcher's own shape.
 * `square` fills the corners, for iOS, which rounds them itself.
 */
export function MarkSvg({
  size,
  fill,
  on,
  scale = 1,
  square = false,
  className,
}: {
  size?: number;
  fill: string;
  on: string;
  scale?: number;
  square?: boolean;
  className?: string;
}) {
  const shift = 16 * (1 - scale);
  const at = (value: number) => value * scale + shift;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx={square ? 0 : 10} fill={fill} />
      <rect
        x={at(8.5)}
        y={at(7)}
        width={5 * scale}
        height={18 * scale}
        rx={2.5 * scale}
        fill={on}
      />
      <circle cx={at(19)} cy={at(13)} r={6 * scale} fill={on} />
      <circle cx={at(19)} cy={at(13)} r={2.2 * scale} fill={fill} />
    </svg>
  );
}

/** The mark in the app, drawn from tokens so it follows the theme. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <MarkSvg
      fill="var(--accent)"
      on="var(--on-accent)"
      className={cn("size-9 shrink-0", className)}
    />
  );
}
