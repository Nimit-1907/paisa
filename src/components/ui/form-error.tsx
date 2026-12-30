import { cn } from "@/lib/utils";

/**
 * Why a form did not save, read out as it appears. Nothing when all is well.
 * An error that belongs to one field goes on its `FormRow` instead.
 */
export function FormError({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  if (!children) return null;

  return (
    <p role="alert" className={cn("text-expense text-sm", className)}>
      {children}
    </p>
  );
}
