import { cn } from "@/lib/utils";

/**
 * The page under every signed-in screen: soft, with white cards on it, how
 * wide it may be, and where its gutters come from.
 *
 * - `reading` (the default), 768px, for a screen you read down.
 * - `wide`, 1200px, for one you scan across. Most of those stop at 1040px.
 *
 * The gutters live here too, because `PageHeader` bleeds past them with
 * `-mx-4 lg:-mx-6`. The two have to agree.
 */
export function PageShell({
  width = "reading",
  className,
  children,
}: {
  width?: "reading" | "wide";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-ground=""
      className={cn(
        "on-ground mx-auto w-full px-4 lg:px-6",
        width === "reading" ? "max-w-3xl" : "max-w-[1200px]",
        className,
      )}
    >
      {children}
    </div>
  );
}
