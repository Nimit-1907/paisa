"use client";

import * as React from "react";

import Link from "next/link";

import { Card } from "@/components/shared/surface";
import { CalendarDays, X } from "@/components/icons";

import { Amount } from "@/components/shared/amount";
import { Button } from "@/components/ui/button";
import { periodParams } from "@/lib/period";
import type { WeeklyRecap } from "@/lib/queries/analysis";
import { compareWithUsual } from "@/lib/weekly-recap";

/** Which week's recap was put away, on this device. */
const DISMISSED_KEY = "paisa.recap.dismissed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * Last week in one row: what went out, against a usual week, and on what.
 * Tapping it opens that week.
 *
 * Shown all week and put away with ×, for that week only. Remembered on this
 * device, which is all a "seen it" needs.
 */
export function WeeklyRecapCard({ recap }: { recap: WeeklyRecap }) {
  // Hidden until the device has said whether it was put away, so it never
  // flashes in and out.
  const dismissed = React.useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(DISMISSED_KEY),
    () => recap.from,
  );
  const [hidden, setHidden] = React.useState(false);

  if (hidden || dismissed === recap.from) return null;

  const spent = BigInt(recap.spent);
  const comparison = compareWithUsual(spent, BigInt(recap.usual));
  const most = recap.top ? `most on ${recap.top.name}` : null;
  const said = comparison
    ? [comparison, most].filter(Boolean).join(", ")
    : most?.replace(/^m/, "M");
  const week = { kind: "week" as const, from: recap.from, to: recap.to };

  return (
    <Card
      as="section"
      aria-label="Last week"
      className="mt-2 flex items-center gap-1 py-1 pr-1 pl-4"
    >
      <Link
        href={`/analysis?${new URLSearchParams(periodParams(week)).toString()}`}
        className="rounded-control flex min-h-14 min-w-0 flex-1 items-center gap-3 leading-[1.35]"
      >
        <CalendarDays className="size-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0">
          <span className="font-semibold">
            <Amount value={spent} signDisplay="never" whole />
          </span>{" "}
          <span className="text-text-secondary">last week</span>
          {said ? (
            <span className="text-text-secondary block text-sm">{said}</span>
          ) : null}
        </span>
      </Link>
      <Button
        variant="ghost"
        size="icon-touch"
        className="text-text-secondary shrink-0"
        aria-label="Hide last week"
        onClick={() => {
          window.localStorage.setItem(DISMISSED_KEY, recap.from);
          setHidden(true);
        }}
      >
        <X className="size-5" aria-hidden="true" />
      </Button>
    </Card>
  );
}
