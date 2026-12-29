import { ListCard } from "@/components/shared/surface";

/** What is true of a thing, a line each: its name on the left, then it. */
export function Facts({ children }: { children: React.ReactNode }) {
  return <ListCard as="dl">{children}</ListCard>;
}

export function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 py-2.5">
      <dt className="text-text-secondary shrink-0 text-sm">{label}</dt>
      <dd className="min-w-0 text-right font-semibold break-words">
        {children}
      </dd>
    </div>
  );
}
