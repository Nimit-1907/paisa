"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { queueSharedSms } from "@/actions/sms";
import { useUnlocked } from "@/components/app-lock/use-unlocked";
import { useCurrency, useTimeZone } from "@/components/profile-provider";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { PageShell } from "@/components/layout/page-shell";
import { NoAccount } from "@/components/records/no-account";
import { sharedDraft } from "@/lib/share";
import { isBankSms } from "@/lib/sms-parse";
import { toast } from "@/lib/toast";

/**
 * Opens Add Record with what was shared, over Records.
 *
 * The URL becomes /records at once, so Back does not land on the share
 * again and a reload does not re-open it. Nothing is saved here: the
 * person checks the amount, picks the category and taps Save.
 *
 * A bank's own SMS (it names the account or card) goes to To review
 * instead, to be approved like the rest; if that fails, Add Record opens
 * as for anything else, so a share is never lost.
 */
export function ShareLanding({ text }: { text: string }) {
  const sheet = useRecordSheet();
  const currency = useCurrency();
  const timeZone = useTimeZone();
  const router = useRouter();
  const opened = React.useRef(false);
  const unlocked = useUnlocked();

  const bank = isBankSms(text);

  React.useEffect(() => {
    // Once the accounts are here: with none, the sheet would only shut again.
    if (opened.current || !sheet.sheetData || !sheet.ready || !unlocked) {
      return;
    }
    opened.current = true;

    const openAddRecord = () => {
      router.replace("/records");
      sheet.openFilled(
        sharedDraft(text, {
          decimals: currency.decimals,
          timeZone,
          now: new Date(),
        }),
      );
    };

    if (!bank) {
      openAddRecord();
      return;
    }

    queueSharedSms({ text })
      .then((result) => {
        if (!result.ok) {
          toast.error(result.error);
          openAddRecord();
          return;
        }
        toast.success(
          result.data.duplicate
            ? "That SMS is already waiting for review"
            : "Added for review",
        );
        router.replace("/review");
      })
      .catch((thrown: unknown) => {
        console.error("[share]", thrown);
        openAddRecord();
      });
  }, [sheet, unlocked, text, bank, currency.decimals, timeZone, router]);

  // Not when they only failed to load: that has its own message and Retry.
  if (!sheet.ready && !sheet.sheetData?.failed && !opened.current) {
    return (
      <PageShell>
        <NoAccount />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <p className="text-text-secondary py-10 text-center text-sm">
        {bank ? "Adding the SMS for review…" : "Opening the shared payment…"}
      </p>
    </PageShell>
  );
}
