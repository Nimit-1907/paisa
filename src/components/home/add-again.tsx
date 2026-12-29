"use client";

import * as React from "react";

import { toast } from "@/lib/toast";

import { useLanding } from "@/components/home/landing";
import { useCurrency, useTimeZone } from "@/components/profile-provider";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { Amount } from "@/components/shared/amount";
import { SectionHeader } from "@/components/shared/section-header";
import { Tile } from "@/components/shared/tile";
import type { QuickAdd } from "@/lib/queries/accounts";
import { quickAddValues } from "@/lib/record-draft";

/** What this person buys over and over. One tap saves it, with Undo. */
export function AddAgain({
  quickAdds,
}: {
  /** Each with the colour its category has on this page. */
  quickAdds: QuickAdd[];
}) {
  const sheet = useRecordSheet();
  const currency = useCurrency();
  const timeZone = useTimeZone();
  const landing = useLanding();
  const saving = React.useRef(false);
  const [busy, setBusy] = React.useState(false);

  async function save(quick: QuickAdd, button: Element) {
    // The ref and not the state: a double tap arrives before a render.
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    landing.from(button);
    try {
      const result = await sheet.save(
        quickAddValues(quick, currency.decimals, timeZone),
        { editingId: null },
      );
      if (!result.ok) toast.error(result.error);
    } catch (thrown) {
      console.error("[records]", thrown);
      toast.error("Could not save. Check your connection and try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <section aria-label="Add again">
      <SectionHeader
        large
        title="Add again"
        trailing={
          <span className="text-text-secondary text-sm">One tap saves it</span>
        }
      />
      <ul className="slide-row">
        {quickAdds.map((quick) => (
          <li
            key={`${quick.categoryId}-${quick.amount}-${quick.accountId}`}
            className="max-w-[80%] shrink-0 snap-start"
          >
            <button
              type="button"
              disabled={!sheet.ready}
              aria-busy={busy}
              onClick={(event) => void save(quick, event.currentTarget)}
              className="bg-surface pressable hoverable:bg-surface-muted flex h-[52px] w-full items-center gap-2.5 rounded-full pr-4 pl-[7px] text-left"
            >
              <Tile
                tinted
                tint={quick.tint}
                icon={quick.icon}
                className="size-[38px] rounded-full"
              />
              <span className="min-w-0 truncate">
                <span className="font-semibold">
                  {quick.note ?? quick.name}
                </span>{" "}
                <span className="text-text-secondary">
                  <Amount value={BigInt(quick.amount)} paise="trim" />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
