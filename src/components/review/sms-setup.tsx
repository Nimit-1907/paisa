"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, RefreshCw } from "@/components/icons";
import { toast } from "@/lib/toast";

import { addSampleSms, renewSmsLink } from "@/actions/sms";
import { useTimeZone } from "@/components/profile-provider";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Section } from "@/components/shared/section";
import { Card } from "@/components/shared/surface";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { dateFormat } from "@/lib/date-format";

const SHARE_STEPS = {
  android: [
    "Install Paisa on your phone: in Chrome, open the menu and tap Install app (or Add to Home screen). Paisa only shows in the share list once it is installed.",
    "In Messages, long-press a bank SMS and tap Share, then pick Paisa.",
    "It waits in To review. Approve adds it to your records.",
  ],
  iphone: [
    "iPhone does not offer web apps in its share list, so copy instead: in Messages, long-press a bank SMS and tap Copy.",
    "In Paisa, open To review and tap Paste an SMS.",
    "It waits there for Approve, like any other.",
  ],
} as const;

const FORWARD_STEPS = {
  android: [
    "Install an SMS forwarding app from the Play Store, for example SMS Forwarder.",
    "Add a rule for messages from your bank, or containing debited or credited.",
    "Set the rule to send the message to your private link (a web address, method POST).",
    "Let the app run in the background: exempt it from battery saving.",
    "Send yourself a test: the next bank SMS should arrive in To review within seconds.",
  ],
  iphone: [
    "Open Shortcuts, tap Automation, then New Automation, then Message.",
    "Set Message Contains to debited. Make a second automation for credited.",
    "Choose Run Immediately, so it does not ask each time.",
    "Add the action Get Contents of URL: your private link, method POST, request body Form, with a field named text set to Shortcut Input (the message).",
    "The next bank SMS should arrive in To review within seconds.",
  ],
} as const;

/**
 * How bank SMS reach To review. By hand first, sharing on Android and
 * pasting anywhere, because it needs nothing installed. Forwarding every
 * SMS automatically with an app is folded away below for anyone who wants
 * it.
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
  const [forwarding, setForwarding] = React.useState(false);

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
    <div className="space-y-2">
      <SegmentedControl
        label="Your phone"
        value={phone}
        onChange={setPhone}
        options={[
          { value: "android", label: "Android" },
          { value: "iphone", label: "iPhone" },
        ]}
      />
      <Section
        title={
          phone === "android" ? "Share a bank SMS" : "Copy and paste a bank SMS"
        }
      >
        <Card className="space-y-4 p-4">
          <ol className="list-decimal space-y-2.5 pl-5 leading-snug">
            {SHARE_STEPS[phone].map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <Button
            variant="secondary"
            size="touch"
            className="w-full"
            disabled={sampling}
            onClick={() =>
              startSampling(async () => {
                const result = await addSampleSms().catch(() => null);
                if (!result) {
                  toast.error(
                    "Could not add the sample. Check your connection.",
                  );
                  return;
                }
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
        </Card>
      </Section>

      <Section
        title="Forward them"
        description="With an app or Shortcut on your phone"
        trailing={
          <Button
            variant="ghost"
            size="touch"
            className="-mr-2 px-3"
            aria-expanded={forwarding}
            onClick={() => setForwarding((open) => !open)}
          >
            {forwarding ? "Hide" : "Show"}
          </Button>
        }
      >
        {forwarding ? (
          <div className="space-y-2">
            <Card className="space-y-3 p-4">
              <h3 className="font-semibold">Your private link</h3>
              <p className="bg-surface rounded-control text-text-secondary px-3 py-2.5 text-sm break-all select-all">
                {origin ? link : "…"}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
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
                  variant="secondary"
                  size="touch"
                  className="flex-1"
                  disabled={renewing}
                  onClick={() => setConfirming(true)}
                >
                  {renewing ? (
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <RefreshCw className="size-4" aria-hidden="true" />
                  )}
                  New link
                </Button>
              </div>
              <p className="text-text-secondary text-sm">
                Anyone with this link can put messages in your review list,
                never in your records. Make a new link if it leaks.
              </p>
              <p className="text-sm font-semibold" role="status">
                {lastReceivedAt
                  ? `Last message arrived ${when.format(new Date(lastReceivedAt))}.`
                  : "No message has arrived yet."}
              </p>
            </Card>
            <Card className="p-4">
              <ol className="list-decimal space-y-2.5 pl-5 leading-snug">
                {FORWARD_STEPS[phone].map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </Card>
          </div>
        ) : null}
      </Section>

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
            const result = await renewSmsLink().catch(() => null);
            setConfirming(false);
            if (!result) {
              toast.error("Could not make a new link. Check your connection.");
              return;
            }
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
