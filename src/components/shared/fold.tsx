"use client";

import * as React from "react";

import { ChevronDown } from "@/components/icons";
import { cn } from "@/lib/utils";

/** What is kept but rarely wanted, "Archived 3", folded away until asked. */
export function Fold({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <section aria-label={title}>
      <button
        type="button"
        onClick={() => setOpen((on) => !on)}
        aria-expanded={open}
        className="text-text-secondary hoverable:text-text rounded-control flex min-h-11 w-full items-center gap-1.5 px-1 font-semibold"
      >
        {title} {count}
        <ChevronDown
          className={cn(
            "size-4 transition-transform motion-reduce:transition-none",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      {open ? children : null}
    </section>
  );
}
