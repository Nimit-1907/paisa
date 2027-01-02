import { Card } from "@/components/shared/surface";
import { SectionHeader } from "@/components/shared/section-header";
import { cn } from "@/lib/utils";

/** One of the cards under the answer, with its heading. */
export function Section({
  title,
  wide = false,
  trailing,
  className,
  children,
}: {
  title: string;
  /** Both columns of a wide screen. */
  wide?: boolean;
  /** On the right of the heading. */
  trailing?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn("mt-4 min-w-0 scroll-mt-2", wide && "lg:col-span-2")}
    >
      <SectionHeader title={title} trailing={trailing} />
      <Card className={cn("px-4 py-1", className)}>{children}</Card>
    </section>
  );
}
