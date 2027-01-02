"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { setUpiId } from "@/actions/groups";
import { Copy, QrCode as QrIcon } from "@/components/icons";
import type { MemberChoice } from "@/components/groups/types";
import { QrCode } from "@/components/shared/qr-code";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/lib/toast";
import { upiLink } from "@/lib/upi";

/**
 * How to pay somebody: their UPI ID to copy, and a code to scan. Without one
 * it can be added here, by them or, for a name only, by anyone.
 */
export function UpiCard({
  groupId,
  groupName,
  person,
  amount,
}: {
  groupId: string;
  groupName: string;
  /** Who is paid. */
  person: MemberChoice;
  /** In paise, as typed so far. */
  amount: bigint;
}) {
  const router = useRouter();
  const [showing, setShowing] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [error, setError] = React.useState<string>();
  const [saving, setSaving] = React.useState(false);
  const code = React.useRef<HTMLDivElement>(null);
  const whose = person.isMe ? "Your" : `${person.name}'s`;

  // It opens under the fold of the sheet, where nobody would see it had.
  React.useEffect(() => {
    if (showing) code.current?.scrollIntoView({ block: "nearest" });
  }, [showing]);

  async function save() {
    setSaving(true);
    setError(undefined);
    try {
      const result = await setUpiId({
        memberId: person.id,
        groupId,
        upiId: typed,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setAdding(false);
      router.refresh();
    } catch {
      setError("Could not save that. Check your connection.");
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(person.upiId ?? "");
      toast.success("UPI ID copied");
    } catch {
      toast.error("Could not copy. Long-press the UPI ID to copy it instead.");
    }
  }

  if (!person.upiId) {
    if (person.joined && !person.isMe) return null;
    if (!adding) {
      return (
        <Button
          variant="outline"
          size="touch"
          className="w-full"
          onClick={() => setAdding(true)}
        >
          <QrIcon className="size-4" aria-hidden="true" />
          Add {person.isMe ? "your" : whose} UPI ID
        </Button>
      );
    }
    return (
      <div className="space-y-2">
        <FormRow
          id="upi-id"
          label={`${whose} UPI ID`}
          required
          error={error}
          hint="Everyone in the group can see it"
        >
          {(props) => (
            <Input
              {...props}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder="name@bank"
              inputMode="email"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={129}
            />
          )}
        </FormRow>
        <Button
          variant="outline"
          size="touch"
          className="w-full"
          disabled={!typed.trim() || saving}
          onClick={() => void save()}
        >
          {saving ? <Spinner /> : null}
          Save UPI ID
        </Button>
      </div>
    );
  }

  return (
    <section aria-label={`${whose} UPI ID`} className="space-y-3">
      <p className="text-sm">
        <span className="text-text-secondary block">{whose} UPI ID</span>
        <span className="block font-semibold break-all select-text">
          {person.upiId}
        </span>
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="touch"
          className="flex-1"
          onClick={() => void copy()}
        >
          <Copy className="size-4" aria-hidden="true" />
          Copy
        </Button>
        <Button
          variant="outline"
          size="touch"
          className="flex-1"
          aria-expanded={showing}
          onClick={() => setShowing((on) => !on)}
        >
          <QrIcon className="size-4" aria-hidden="true" />
          {showing ? "Hide QR code" : "QR code"}
        </Button>
      </div>
      {showing ? (
        <div ref={code} className="space-y-2">
          <QrCode
            value={upiLink({
              id: person.upiId,
              name: person.name,
              amount,
              note: groupName,
            })}
            label={`QR code to pay ${person.isMe ? "you" : person.name}`}
          />
          <p className="text-text-secondary text-center text-sm">
            Scan it with any UPI app
          </p>
        </div>
      ) : null}
    </section>
  );
}
