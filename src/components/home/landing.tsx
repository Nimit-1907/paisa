"use client";

import * as React from "react";

import { useFormatMoney, useTimeZone } from "@/components/profile-provider";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { instantToLocal } from "@/lib/dates";
import type { TransactionRow } from "@/lib/queries/transactions";

type Flight = { id: string; text: string; from: DOMRect; to: Element };

const LandingContext = React.createContext<{
  /** Where the next saved amount sets off from: the button that saved it. */
  from: (node: Element) => void;
  /** A record made without the sheet, so nobody else announces it. */
  saved: (id: string) => void;
}>({ from: () => {}, saved: () => {} });

export const useLanding = () => React.useContext(LandingContext);

/**
 * Home's one flourish: a saved amount leaves the finger and lands in the
 * bar of its own day, or on the balance when it is money in.
 *
 * It waits for the new row to arrive from the server, so what flies is
 * always something that was really saved. Nothing depends on it: with
 * reduced motion, or the card scrolled away, the figures just change.
 */
export function Landing({
  rows,
  children,
}: {
  rows: TransactionRow[];
  children: React.ReactNode;
}) {
  const { lastSavedId } = useRecordSheet();
  const formatMoney = useFormatMoney();
  const timeZone = useTimeZone();
  const origin = React.useRef<DOMRect | null>(null);
  // What was here when the page opened, and what has already landed.
  const settled = React.useRef(new Set(rows.map((row) => row.id)));
  const [madeHere, setMadeHere] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<string | null>(null);
  const [flight, setFlight] = React.useState<Flight | null>(null);

  // Kept after the sheet clears its own: the refresh may take longer.
  React.useEffect(() => {
    if (lastSavedId) setSaved(lastSavedId);
  }, [lastSavedId]);

  React.useEffect(() => {
    const row = rows.find(
      (entry) =>
        (entry.id === saved || entry.id === madeHere) &&
        !settled.current.has(entry.id),
    );
    if (!row) return;
    settled.current.add(row.id);

    const from = origin.current ?? thumb();
    origin.current = null;
    if (
      row.type === "transfer" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const day = instantToLocal(row.occurredAt, timeZone).slice(0, 10);
    const to = document.querySelector(
      row.type === "expense"
        ? `[data-ribbon-day="${day}"]`
        : "[data-home-balance]",
    );
    if (!to || !inView(to)) return;

    setFlight({
      id: row.id,
      text: `${row.type === "income" ? "+" : ""}${formatMoney(BigInt(row.amount), { paise: "trim" })}`,
      from,
      to,
    });
  }, [rows, saved, madeHere, formatMoney, timeZone]);

  const value = React.useMemo(
    () => ({
      from: (node: Element) => {
        origin.current = node.getBoundingClientRect();
      },
      saved: setMadeHere,
    }),
    [],
  );

  return (
    <LandingContext.Provider value={value}>
      {children}
      {flight ? (
        <Flyer key={flight.id} {...flight} onEnd={() => setFlight(null)} />
      ) : null}
    </LandingContext.Provider>
  );
}

function Flyer({ text, from, to, onEnd }: Flight & { onEnd: () => void }) {
  const node = React.useRef<HTMLSpanElement>(null);
  const end = React.useRef(onEnd);
  end.current = onEnd;

  React.useLayoutEffect(() => {
    const flyer = node.current;
    if (!flyer) return;
    const half = flyer.offsetWidth / 2;
    const target = to.getBoundingClientRect();
    const x0 = from.left + from.width / 2 - half;
    const y0 = from.top;
    const x1 = target.left + target.width / 2 - half;
    const y1 = target.top - 20;

    const move = flyer.animate(
      [
        { transform: `translate(${x0}px, ${y0}px)` },
        {
          transform: `translate(${(x0 + x1) / 2 - 24}px, ${Math.min(y0, y1) + Math.abs(y0 - y1) * 0.35}px) scale(1.08)`,
          offset: 0.5,
        },
        {
          transform: `translate(${x1}px, ${y1}px) scale(0.35)`,
          opacity: 0.6,
        },
      ],
      { duration: 560, easing: "cubic-bezier(.4,0,.3,1)", fill: "both" },
    );
    move.onfinish = () => {
      if (to.hasAttribute("data-ribbon-day")) {
        to.animate(
          [
            {},
            {
              boxShadow:
                "0 0 0 6px color-mix(in srgb, var(--on-hero) 35%, transparent)",
              offset: 0.4,
            },
            {},
          ],
          { duration: 500, easing: "ease-out" },
        );
      }
      end.current();
    };
    return () => move.cancel();
  }, [from, to]);

  return (
    <span
      ref={node}
      aria-hidden="true"
      className="amount bg-on-hero text-hero rounded-segment shadow-float pointer-events-none fixed top-0 left-0 z-50 px-4 py-2 font-semibold"
    >
      {text}
    </span>
  );
}

/** Where a thumb rests: a record saved from the sheet sets off from there. */
function thumb(): DOMRect {
  return new DOMRect(window.innerWidth / 2, window.innerHeight - 80, 0, 0);
}

function inView(node: Element): boolean {
  const box = node.getBoundingClientRect();
  return box.bottom > 0 && box.top < window.innerHeight;
}
