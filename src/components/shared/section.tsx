import { SectionHeader } from "@/components/shared/section-header";
import { cn } from "@/lib/utils";

/**
 * One group on a screen: its heading, and the card under it. Every screen is
 * a `space-y-4` stack of these under its lead card.
 */
export function Section({
  title,
  label = typeof title === "string" ? title : undefined,
  className,
  children,
  ...header
}: Omit<React.ComponentProps<typeof SectionHeader>, "className"> & {
  /** Its name for a screen reader, when the title is not plain words. */
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={label} className={cn("min-w-0", className)}>
      <SectionHeader title={title} {...header} />
      {children}
    </section>
  );
}
