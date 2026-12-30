"use client";

import * as React from "react";

import { ChevronDown } from "@/components/icons";
import { Initials } from "@/components/shared/initials";
import { cn } from "@/lib/utils";

/** As many as fit side by side at 360px with a name under each. */
const MOST = 5;

/**
 * Everyone in it: circles in a stack that spread apart on a tap, with a name
 * under each.
 */
export function FaceStack({
  people,
}: {
  people: { id: string; name: string }[];
}) {
  const [open, setOpen] = React.useState(false);
  const shown = people.length > MOST ? people.slice(0, MOST - 1) : people;
  const rest = people.length - shown.length;
  const words = `${people.length} ${people.length === 1 ? "person" : "people"}`;
  const cells = shown.length + (rest > 0 ? 1 : 0);

  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => setOpen((on) => !on)}
      data-open={open || undefined}
      className="face-stack rounded-control relative block w-full py-1 pr-6 text-left"
      style={{ "--cells": Math.max(4, cells) } as React.CSSProperties}
    >
      <span className="sr-only">
        {words}: {people.map(({ name }) => name).join(", ")}
      </span>
      <span aria-hidden="true" className="flex">
        {shown.map((person, index) => (
          <Face key={person.id} index={index} name={person.name}>
            <Initials name={person.name} />
          </Face>
        ))}
        {rest > 0 ? (
          <Face index={shown.length} name="More">
            <span className="bg-surface-muted flex size-10 items-center justify-center rounded-full text-sm font-semibold">
              +{rest}
            </span>
          </Face>
        ) : null}
      </span>
      <ChevronDown
        className={cn(
          "text-text-secondary absolute top-4 right-0 size-4 transition-transform motion-reduce:transition-none",
          open && "rotate-180",
        )}
        aria-hidden="true"
      />
    </button>
  );
}

function Face({
  index,
  name,
  children,
}: {
  index: number;
  name: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className="face"
      style={{ "--at": index, zIndex: MOST - index } as React.CSSProperties}
    >
      <span className="ring-panel block w-fit rounded-full ring-2">
        {children}
      </span>
      <span className="face-name">
        <span className="block truncate overflow-hidden pt-1 pr-2 text-sm">
          {name}
        </span>
      </span>
    </span>
  );
}
