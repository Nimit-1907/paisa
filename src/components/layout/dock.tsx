"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Plus } from "@/components/icons";
import { NavIcon } from "@/components/layout/link-pending";
import { Glide } from "@/components/shared/glide";
import { MorePending, useMoreOpening } from "@/components/more/more-at-once";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { NAV_ITEMS, type NavItem, isNavItemActive } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * The navigation below `lg`: a floating bar and, beside it, Add.
 *
 * Four tabs, each with its name, because an icon alone is a guess. Add is
 * its own round button rather than a fifth tab: it opens something instead
 * of going somewhere, and it sits under the right thumb.
 *
 * The wrapper lets taps through, so the strip of page either side of the
 * bar is still the page.
 */
export function Dock() {
  const pathname = usePathname();
  const sheet = useRecordSheet();
  // More is on screen before its address is.
  const shown = useMoreOpening() ? "/more" : pathname;

  return (
    <nav
      aria-label="Main"
      // Away while records are being picked: their bar takes its place.
      className="in-data-[picking]:invisible pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex items-center justify-center gap-2 px-4 lg:hidden"
    >
      <ul className="bg-dock rounded-dock isolate shadow-float pointer-events-auto grid h-16 max-w-md flex-1 grid-cols-4 gap-0.5 p-1">
        {NAV_ITEMS.map((item) => (
          <li key={item.href} className="min-w-0">
            <DockLink item={item} active={isNavItemActive(item, shown)} />
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => sheet.openAdd()}
        disabled={!sheet.ready}
        aria-label="Add record"
        className="bg-cta text-on-cta shadow-cta pressable pointer-events-auto flex size-[62px] shrink-0 items-center justify-center rounded-full"
      >
        <Plus className="size-7" aria-hidden="true" />
      </button>
    </nav>
  );
}

function DockLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      prefetch
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-[28px] text-xs transition-colors duration-150",
        active
          ? "text-accent font-semibold"
          : "text-text-secondary hoverable:text-text",
      )}
    >
      {active ? <Glide group="dock" className="bg-accent-soft" /> : null}
      {item.href === "/more" ? <MorePending /> : null}
      <NavIcon icon={item.icon} className="size-6 shrink-0" />
      <span className="relative z-10">{item.label}</span>
    </Link>
  );
}
