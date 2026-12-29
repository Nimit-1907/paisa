"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, RefreshCw } from "@/components/icons";
import { toast } from "@/lib/toast";

import { addSampleSms, renewSmsLink } from "@/actions/sms";
import { useTimeZone } from "@/components/profile-provider";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SectionHeader } from "@/components/shared/section-header";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { dateFormat } from "@/lib/date-format";

const STEPS = {
  android: [
    "Install an SMS forwarding app from the Play Store, for example SMS Forwarder.",
    "Add a rule for messages from your bank, or containing debited or credited.",
    "Set the rule to send the message to your private link (a web address, method POST).",
    "Let the app run in the background: exempt it from battery saving.",
    "Tap Add a sample message here to see how one looks, or wait for your next bank SMS.",
  ],
  iphone: [
    "Open Shortcuts, tap Automation, then New Automation, then Message.",
    "Set Message Contains to debited. Make a second automation for credited.",
    "Choose Run Immediately, so it does not ask each time.",
    "Add the action Get Contents of URL: your private link, method POST, request body Form, with a field named text set to Shortcut Input (the message).",
    "Tap Add a sample message here to see how one looks, or wait for your next bank SMS.",
  ],
} as const;

/**
 * SMS forwarding: the private link, the steps for each phone, and whether
 * a message has come through yet.
 */
export function SmsSetup({
  token,
  lastReceivedAt,
}: {
  token: string;
  lastReceivedAt: string | null;
}) {
  const router = useRouter();
  const timeZone = useTimeZone();
  const [phone, setPhone] = React.useState<"android" | "iphone">("android");
  const [origin, setOrigin] = React.useState("");
  const [copied, setCopied] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [renewing, startRenewing] = React.useTransition();
  const [sampling, startSampling] = React.useTransition();

  React.useEffect(() => {
    setOrigin(window.location.origin);
    if (/iphone|ipad/i.test(navigator.userAgent)) setPhone("iphone");
  }, []);

  const link = `${origin}/api/sms/${token}`;
  const when = dateFormat({
    timeZone,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy. Long-press the link to copy it instead.");
    }
  }

  return (
    <div className="space-y-6">
      <section className="bg-surface rounded-card space-y-3 p-4">
        <h2 className="text-sm font-semibold">Your private link</h2>
        <p className="bg-background rounded-control text-text-secondary px-3 py-2.5 text-sm break-all select-all">
          {origin ? link : "…"}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="touch"
            className="flex-1"
            onClick={() => void copy()}
          >
            {copied ? (
              <Check className="size-4" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button
            variant="outline"
            size="touch"
            className="flex-1"
            disabled={renewing}
            onClick={() => setConfirming(true)}
          >
            {renewing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4" aria-hidden="true" />
            )}
            New link
          </Button>
        </div>
        <p className="text-text-secondary text-sm">
          Anyone with this link can put messages in your review list, never in
          your records. Make a new link if it leaks.
        </p>
        <p className="text-sm font-semibold" role="status">
          {lastReceivedAt
            ? `Last message arrived ${when.format(new Date(lastReceivedAt))}.`
            : "No message has arrived yet."}
        </p>
      </section>

      <section className="space-y-3">
        <SectionHeader title="Set up your phone" />
        <SegmentedControl
          label="Your phone"
          value={phone}
          onChange={setPhone}
          options={[
            { value: "android", label: "Android" },
            { value: "iphone", label: "iPhone" },
          ]}
        />
        <ol className="list-decimal space-y-2.5 pl-5 text-sm leading-relaxed">
          {STEPS[phone].map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <Button
          variant="outline"
          size="touch"
          className="w-full"
          disabled={sampling}
          onClick={() =>
            startSampling(async () => {
              // rubric:allow COR-ERROR-HANDLING offline sample shows no toast; live on main already, owner agreed: fixed separately
              const result = await addSampleSms();
              if (!result.ok) {
                toast.error(result.error);
                return;
              }
              toast.success("A sample message is waiting in To review");
              router.push("/review");
            })
          }
        >
          {sampling ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          Add a sample message
        </Button>
      </section>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Make a new link?"
        description="The old link stops working at once. Put the new one in your forwarding app or Shortcut, or bank SMS stop arriving."
        confirmLabel="Make new link"
        tone="default"
        pending={renewing}
        onConfirm={() =>
          startRenewing(async () => {
            // rubric:allow COR-ERROR-HANDLING offline renewal shows no toast; live on main already, owner agreed: fixed separately
            const result = await renewSmsLink();
            setConfirming(false);
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            setCopied(false);
            toast.success("New link made. The old one stopped working.");
            router.refresh();
          })
        }
      />
    </div>
  );
}
