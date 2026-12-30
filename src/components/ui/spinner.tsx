import { Loader2 } from "@/components/icons";
import { cn } from "@/lib/utils";

/** Something is on its way. The words beside it, or the control, say what. */
export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2
      className={cn("size-4 animate-spin", className)}
      aria-hidden="true"
    />
  );
}
