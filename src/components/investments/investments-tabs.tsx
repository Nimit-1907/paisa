"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Glide } from "@/components/shared/glide";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/investments", label: "Overview" },
  { href: "/investments/holdings", label: "Holdings" },
  { href: "/investments/goals", label: "Goals" },
  { href: "/investments/growth", label: "Growth" },
] as const;

/**
 * The four Investments screens, one tap apart.
 *
 * Shaped like the segmented control because it does the same job, picking
 * one view of the same money, but these are links: each screen has its own
 * address, so Back and a shared link land where they should.
 */
export function InvestmentsTabs() {
  const pathname = usePathname();

  const active = (href: string) =>
    href === "/investments"
      ? pathname === "/investments"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav
      aria-label="Investments"
      className="isolate -mx-0.5 -mt-1 mb-2 flex gap-1.5 overflow-x-auto p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {TABS.map((tab) => {
        const current = active(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "rounded-segment pressable relative flex h-11 shrink-0 items-center justify-center px-2.5 text-sm min-[380px]:px-3.5 font-semibold",
              current
                ? "text-accent"
                : "bg-surface text-text hoverable:bg-surface-muted",
            )}
          >
            {current ? <Glide group="investments" className="chosen" /> : null}
            <span className="relative z-10">{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
