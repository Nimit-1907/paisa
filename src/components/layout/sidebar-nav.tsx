"use client";

import { BrandMark } from "@/components/shared/brand-mark";
import * as React from "react";
import Link from "next/link";

import { TabPending, useShownPath } from "@/components/layout/at-once";
import { NavIcon } from "@/components/layout/link-pending";

import { type Icon, Plus } from "@/components/icons";

import { Glide } from "@/components/shared/glide";
import { Magnet } from "@/components/shared/magnet";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { Button } from "@/components/ui/button";

import { ThemeToggle } from "@/components/theme-toggle";
import {
  MORE_GROUPS,
  NAV_ITEMS,
  isNavItemActive,
  isPathActive,
} from "@/lib/nav";
import { cn } from "@/lib/utils";

function SidebarLink({
  href,
  label,
  icon: Icon,
  active,
  prefetch,
}: {
  href: string;
  label: string;
  icon: Icon;
  active: boolean;
  /** `true` for the primary screens: see the note on the dock's links. */
  prefetch?: true;
}) {
  return (
    <li>
      <Link
        href={href}
        prefetch={prefetch}
        aria-current={active ? "page" : undefined}
        className={cn(
          "rounded-control relative flex min-h-11 items-center gap-3 px-3 text-sm font-semibold transition-colors",
          active
            ? "text-accent"
            : "text-text-secondary hoverable:bg-surface hoverable:text-text",
        )}
      >
        {active ? <Glide group="sidebar" className="bg-accent-soft" /> : null}
        {prefetch ? <TabPending href={href} /> : null}
        <NavIcon icon={Icon} lit={active} className="size-[18px] shrink-0" />
        <span className="relative z-10">{label}</span>
      </Link>
    </li>
  );
}

/** Left sidebar shown from `lg` up, replacing the bottom tab bar. */
export function SidebarNav() {
  const pathname = useShownPath();
  const sheet = useRecordSheet();

  return (
    <aside className="bg-background text-text fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r lg:flex">
      <div className="flex items-center gap-2 px-5 py-5">
        <BrandMark />
        <p className="text-xl font-extrabold tracking-tight">Paisa</p>
      </div>

      {/*
        Add, where the dock's accent button is on a phone.

        The dock is `lg:hidden`, and with the separate FAB gone in Phase 14
        the sidebar was the one layout with no way to add a record at all.
      */}
      <Magnet className="px-3 pb-3">
        <Button
          variant="default"
          size="touch"
          className="bg-cta text-on-cta h-13 w-full text-base"
          onClick={() => sheet.openAdd()}
          disabled={!sheet.ready}
        >
          <span className="magnet-label flex items-center gap-2">
            <Plus className="size-[18px]" aria-hidden="true" />
            Add record
          </span>
        </Button>
      </Magnet>

      <nav
        aria-label="Main"
        className="isolate flex-1 overflow-y-auto px-3 pb-3"
      >
        <ul className="space-y-1">
          {NAV_ITEMS.filter((item) => item.href !== "/more").map((item) => (
            <SidebarLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              prefetch
              active={isNavItemActive(item, pathname, {
                includeOwned: false,
              })}
            />
          ))}
        </ul>

        {MORE_GROUPS.map((group) => (
          <React.Fragment key={group.title}>
            <h2 className="text-text-secondary mt-4 mb-1 px-3 text-sm font-semibold">
              {group.title}
            </h2>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <SidebarLink
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  active={isGroupItemActive(item.href, pathname)}
                />
              ))}
            </ul>
          </React.Fragment>
        ))}
      </nav>

      <div className="border-t p-3">
        <ThemeToggle className="w-full justify-between" />
      </div>
    </aside>
  );
}

/**
 * Goals lives under /investments in the URL and under Plan in the list, so
 * the longer path wins: on a goal, Goals is lit and Investments is not.
 */
function isGroupItemActive(href: string, pathname: string): boolean {
  if (href === "/investments" && isPathActive("/investments/goals", pathname)) {
    return false;
  }
  return isPathActive(href, pathname);
}
