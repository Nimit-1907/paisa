"use client";

import * as React from "react";

import Link from "next/link";

import { ChevronRight, X } from "@/components/icons";

import { Amount } from "@/components/shared/amount";
import { Card } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import { periodParams, shortRange } from "@/lib/period";
import type { WeeklyRecap } from "@/lib/queries/analysis";
import { compareWithUsual } from "@/lib/weekly-recap";

/** Which week's recap was put away, on this device. */
const DISMISSED_KEY = "paisa.recap.dismissed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * Last week, in two lines, at the top of Analysis: what went out, how that
 * compares with a usual week, and where most of it went.
 *
 * Shown all week and put away with ×, for that week only; next Monday's
 * comes back. Remembered on this device, which is all a "seen it" needs.
 * Nothing on the server and nothing on Records: the recap is commentary,
 * and Analysis is where the commentary lives.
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
  const week = { kind: "week" as const, from: recap.from, to: recap.to };

  return (
    <Card as="section" aria-label="Last week" className="px-4 pt-3 pb-1">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-text-secondary text-sm font-semibold">
            Last week · {shortRange(week)}
          </h2>
          <p className="amount text-lg font-semibold">
            <Amount value={spent} signDisplay="never" whole /> spent
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-touch"
          className="-my-2 -mr-2 shrink-0"
          aria-label="Hide last week's recap"
          onClick={() => {
            window.localStorage.setItem(DISMISSED_KEY, recap.from);
            setHidden(true);
          }}
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      {comparison || recap.top ? (
        <p className="text-text-secondary text-sm">
          {comparison ? `${comparison}.` : null}
          {comparison && recap.top ? " " : null}
          {recap.top ? (
            <>
              Most on {recap.top.name}:{" "}
              <Amount
                value={BigInt(recap.top.spent)}
                signDisplay="never"
                whole
              />
              .
            </>
          ) : null}
        </p>
      ) : null}

      <Link
        href={`/analysis?${new URLSearchParams(periodParams(week)).toString()}`}
        className="text-accent inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-2 hover:underline"
      >
        See last week
        <ChevronRight className="size-4" aria-hidden="true" />
      </Link>
    </Card>
  );
}
