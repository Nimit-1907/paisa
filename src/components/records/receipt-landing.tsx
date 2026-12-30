"use client";

import * as React from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";

import {
  Clock,
  Receipt as ReceiptIcon,
  TriangleAlert,
} from "@/components/icons";
import { useUnlocked } from "@/components/app-lock/use-unlocked";
import { PageShell } from "@/components/layout/page-shell";
import { useCurrency, useTimeZone } from "@/components/profile-provider";
import { CategoryChoices } from "@/components/records/category-choices";
import { ReceiptPicture } from "@/components/records/receipt-picture";
import { useRecordSheet } from "@/components/records/record-sheet-provider";
import { WorkFill } from "@/components/shared/progress-button";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { receiptHints } from "@/actions/receipts";
import { takeHeldReceipt } from "@/lib/receipt/held";
import { matchAccount, shopCategory } from "@/lib/receipt/match";
import { receiptDraft, type Receipt } from "@/lib/receipt/parse";
import { readReceipt, UnreadablePicture } from "@/lib/receipt/read";
import { readerReady } from "@/lib/receipt/reader-ready";
import { HOME_PATH } from "@/lib/routes";

type Stage = "reading" | "failed" | "pending" | "again";

const NOTHING_READ: Receipt = {
  status: "paid",
  type: "expense",
  amount: null,
  name: null,
  at: null,
  card: null,
};

type Hints = { categoryId: string | null; accountId: string | null };
const NO_HINTS: Hints = { categoryId: null, accountId: null };
/** What was chosen before is a convenience: the record does not wait on it. */
const HINTS_WITHIN_MS = 4000;

/** The category this name had last, and the account these digits are. */
async function hintsFor(receipt: Receipt): Promise<Hints> {
  const last4 = receipt.card?.last4 ?? null;
  if (!receipt.name && !last4) return NO_HINTS;
  try {
    const result = await Promise.race([
      receiptHints({ name: receipt.name, last4, type: receipt.type }),
      new Promise<null>((resolve) =>
        window.setTimeout(() => resolve(null), HINTS_WITHIN_MS),
      ),
    ]);
    return result?.ok ? result.data : NO_HINTS;
  } catch (thrown) {
    console.error("[share] hints", thrown);
    return NO_HINTS;
  }
}

const STOPPED = {
  failed: {
    icon: TriangleAlert,
    title: "Payment failed",
    description: "This payment did not go through, so there is nothing to add.",
  },
  pending: {
    icon: Clock,
    title: "Payment pending",
    description:
      "This payment is still pending. Share it again once it goes through.",
  },
  again: {
    icon: ReceiptIcon,
    title: "Share it again",
    description: "Paisa was not ready for that picture. Share it once more.",
  },
};

/**
 * Reads a shared receipt on this device, then opens Add Record with it.
 *
 * The category is the one this name had last, or a well-known shop's, and
 * one picked here while it reads wins over both. The account is the one its
 * last digits were saved to before. Nothing is saved until Save.
 */
export function ReceiptLanding({ again = false }: { again?: boolean }) {
  const sheet = useRecordSheet();
  const currency = useCurrency();
  const timeZone = useTimeZone();
  const router = useRouter();
  const [stage, setStage] = React.useState<Stage>(again ? "again" : "reading");
  const [picture, setPicture] = React.useState<Blob | null>(null);
  const [categoryId, setCategoryId] = React.useState("");
  const unlocked = useUnlocked();
  const [firstTime, setFirstTime] = React.useState(false);
  const reading = React.useRef<AbortController | null>(null);

  function openWith(
    receipt: Receipt,
    shown: Blob | null,
    hints: Hints = NO_HINTS,
  ) {
    const accounts = sheet.sheetData?.accounts ?? [];
    const open = (sheet.sheetData?.categories ?? []).filter(
      ({ kind }) => kind === receipt.type,
    );
    const guessed = open.some(({ id }) => id === hints.categoryId)
      ? hints.categoryId
      : shopCategory(receipt.name, open);

    router.replace("/records");
    sheet.openFilled({
      ...receiptDraft(receipt, {
        decimals: currency.decimals,
        timeZone,
        now: new Date(),
      }),
      // Picked from the expense categories: money that came in needs its own.
      categoryId: (receipt.type === "expense" && categoryId) || guessed,
      accountId:
        (receipt.card &&
          matchAccount(receipt.card, accounts, hints.accountId)) ??
        "",
      receipt: shown ?? undefined,
    });
  }
  // The reading outlasts renders, and must finish with what is true then.
  const openLatest = React.useRef(openWith);
  React.useEffect(() => {
    openLatest.current = openWith;
  });

  React.useEffect(() => {
    // Behind the lock the picture stays held.
    if (again || !unlocked) return;
    const controller = new AbortController();
    reading.current = controller;

    async function read() {
      let held: Blob | null = null;
      try {
        held = await takeHeldReceipt();
      } catch (thrown) {
        // The phone would not hand the picture over: ask for it again.
        console.error("[share] held receipt", thrown);
      }
      if (controller.signal.aborted) return;
      if (!held) {
        setStage("again");
        return;
      }
      setPicture(held);
      setFirstTime(!readerReady());

      try {
        const receipt = await readReceipt(held, controller.signal);
        if (controller.signal.aborted) return;
        if (receipt.status !== "paid") {
          setStage(receipt.status);
          return;
        }
        const hints = await hintsFor(receipt);
        if (controller.signal.aborted) return;
        openLatest.current(receipt, held, hints);
        if (!receipt.amount) {
          toast.info("Could not read the amount. Type it in.");
        } else if (!receipt.at) {
          toast.info("Could not read the date, so it is set to now");
        }
      } catch (thrown) {
        if (controller.signal.aborted) return;
        console.error("[share]", thrown);
        openLatest.current(
          NOTHING_READ,
          thrown instanceof UnreadablePicture ? null : held,
        );
        toast.info("Could not read that picture. Fill it in yourself.");
      }
    }

    // A tick later, so an effect React runs twice in development does not
    // take the one held picture and then throw it away.
    const start = window.setTimeout(() => void read(), 0);
    return () => {
      window.clearTimeout(start);
      controller.abort();
    };
  }, [again, unlocked]);

  if (stage !== "reading") {
    return (
      <PageShell>
        <EmptyState
          {...STOPPED[stage]}
          action={
            <Button asChild size="main">
              <Link href={HOME_PATH}>Go to Home</Link>
            </Button>
          }
        />
      </PageShell>
    );
  }

  const expenses = (sheet.sheetData?.categories ?? []).filter(
    (category) => category.kind === "expense",
  );
  return (
    <PageShell>
      <div className="flex flex-col gap-6 pt-6">
        <div className="flex items-center gap-4">
          {picture ? (
            <ReceiptPicture
              picture={picture}
              alt=""
              className="rounded-control h-24 w-16 shrink-0 border object-cover object-top"
            />
          ) : (
            <span className="bg-surface-muted rounded-control h-24 w-16 shrink-0" />
          )}
          <div role="status" className="min-w-0 flex-1">
            <h1 className="text-lg font-extrabold">Reading your receipt</h1>
            <p className="text-text-secondary text-sm">
              {firstTime
                ? "The first one takes longer. Pick a category meanwhile."
                : "Pick a category now if you know it."}
            </p>
            <div className="bg-bar-muted relative mt-2 h-1.5 overflow-hidden rounded-full">
              <WorkFill
                state={picture ? "working" : "idle"}
                className="bg-accent rounded-full"
              />
            </div>
          </div>
        </div>
        {expenses.length > 0 ? (
          <CategoryChoices
            id="receipt-category"
            categories={expenses}
            value={categoryId}
            onChange={setCategoryId}
          />
        ) : null}
        <Button
          variant="secondary"
          size="main"
          onClick={() => {
            reading.current?.abort();
            openWith(NOTHING_READ, picture);
          }}
        >
          Enter it myself
        </Button>
      </div>
    </PageShell>
  );
}
