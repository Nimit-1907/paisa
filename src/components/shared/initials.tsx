import { initials } from "@/lib/initials";

/**
 * Whose row it is: a person's or a group's letters where a category has its
 * tile. Round, so a person is never read as a category.
 *
 * Decorative: the name is always written beside it.
 */
export function Initials({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="bg-surface-muted text-text flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
    >
      {initials(name)}
    </span>
  );
}
