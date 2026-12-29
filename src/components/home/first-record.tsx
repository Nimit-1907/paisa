"use client";

import Link from "next/link";

import { ChevronRight, Plus, Target, Wallet } from "@/components/icons";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    href: "/accounts",
    icon: Wallet,
    title: "Add your accounts",
    text: "So your balance starts out right",
  },
  {
    href: "/budgets",
    icon: Target,
    title: "Set a monthly budget",
    text: "See what is left to spend",
  },
];

/** Home before there is anything to show: one thing to do, two for later. */
export function FirstRecord() {
  const sheet = useRecordSheet();
  return (
    <section aria-label="Get started">
      <div className="flex flex-col items-center px-3 pt-8 pb-7 text-center">
        <span className="bg-accent-soft text-accent rounded-sheet flex size-[72px] items-center justify-center">
          <Plus className="size-8" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-xl font-semibold">Add your first record</h2>
        <p className="text-text-secondary mt-1 max-w-[38ch]">
          What did you last spend on? It takes a few seconds, and this page
          fills in from there.
        </p>
        <Button
          size="touch"
          className="bg-cta-glow text-on-cta mt-[18px] h-13 px-6 text-base"
          disabled={!sheet.ready}
          onClick={() => sheet.openAdd()}
        >
          Add a record
        </Button>
      </div>
      <ul>
        {STEPS.map(({ href, icon: Icon, title, text }) => (
          <li key={href} className="border-t">
            <Link href={href} className="flex min-h-[68px] items-center gap-3">
              <span className="bg-surface-muted rounded-control flex size-11 shrink-0 items-center justify-center">
                <Icon className="size-[22px]" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{title}</span>
                <span className="text-text-secondary block text-sm">
                  {text}
                </span>
              </span>
              <ChevronRight
                className="text-text-secondary size-[18px] shrink-0"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
