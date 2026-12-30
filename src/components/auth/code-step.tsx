"use client";

import * as React from "react";

import { verifyEmailCode } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { ActionResult } from "@/lib/action-result";
import { CODE_LENGTH, type VerifyCodeInput } from "@/lib/schemas/auth";
import { toast } from "@/lib/toast";

/** Supabase refuses a second email to the same address within a minute. */
const RESEND_AFTER = 60;

/**
 * The step after an email with a code in it: type the code, and go on.
 *
 * It names the address it sent to, the one moment somebody can still notice
 * a typo, with a button to change it. The last digit submits, so a code
 * filled in by the phone needs no tap.
 */
export function CodeStep({
  email,
  purpose,
  onVerified,
  onResend,
  onChangeEmail,
  children,
}: {
  email: string;
  purpose: VerifyCodeInput["purpose"];
  /** Signed in: go where this flow goes next. */
  onVerified: () => void;
  onResend: () => Promise<ActionResult<undefined>>;
  onChangeEmail: () => void;
  /** What to do when no code comes. */
  children: React.ReactNode;
}) {
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string>();
  // Stays "checking" after a good code: the next screen is on its way, and
  // a code works only once.
  const [busy, setBusy] = React.useState<"checking" | "sending" | null>(null);
  const [left, setLeft] = React.useState(RESEND_AFTER);
  const input = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => input.current?.focus(), []);

  React.useEffect(() => {
    const id = window.setInterval(
      () => setLeft((seconds) => Math.max(seconds - 1, 0)),
      1000,
    );
    return () => window.clearInterval(id);
  }, []);

  async function verify(value: string) {
    if (busy) return;

    setBusy("checking");
    setError(undefined);
    try {
      const result = await verifyEmailCode({ email, code: value, purpose });
      if (result.ok) {
        onVerified();
        return;
      }
      setError(result.error);
      toast.error(result.error);
    } catch (thrown) {
      console.error("[auth]", thrown);
      toast.error("Could not check that. Check your connection.");
    }
    setBusy(null);
    input.current?.select();
  }

  async function resend() {
    setBusy("sending");
    try {
      const result = await onResend();
      if (result.ok) {
        toast.success("New code sent");
        setCode("");
        setError(undefined);
        setLeft(RESEND_AFTER);
        input.current?.focus();
      } else {
        toast.error(result.error);
      }
    } catch (thrown) {
      console.error("[auth]", thrown);
      toast.error("Could not send that. Check your connection.");
    }
    setBusy(null);
  }

  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void verify(code);
      }}
    >
      <div className="text-center">
        <h2 className="text-base font-semibold">Check your email</h2>
        <p className="text-text-secondary mt-1 text-sm">
          Enter the {CODE_LENGTH}-digit code we sent to
        </p>
        <p className="text-text text-sm font-semibold break-all">{email}</p>
      </div>

      <FormRow id="code" label="Code" error={error} required>
        {(field) => (
          <Input
            {...field}
            ref={input}
            name="code"
            value={code}
            // Never disabled or read-only while checking: that would close
            // the phone's keyboard before a second try.
            onChange={(event) => {
              if (busy === "checking") return;
              // Not maxLength: it would cut a pasted "123 456" short.
              const next = event.target.value
                .replace(/\D/g, "")
                .slice(0, CODE_LENGTH);
              setCode(next);
              setError(undefined);
              if (next.length === CODE_LENGTH && next !== code) {
                void verify(next);
              }
            }}
            inputMode="numeric"
            autoComplete="one-time-code"
            className="text-center text-xl font-bold tracking-[0.3em] tabular-nums"
          />
        )}
      </FormRow>

      <Button
        type="submit"
        size="touch"
        className="w-full"
        disabled={busy !== null}
      >
        {busy === "checking" ? (
          <>
            <Spinner />
            Checking…
          </>
        ) : (
          "Continue"
        )}
      </Button>

      <p className="text-text-secondary text-center text-sm">{children}</p>

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          size="touch"
          onClick={onChangeEmail}
          disabled={busy !== null}
        >
          Change email
        </Button>
        <Button
          type="button"
          variant="outline"
          size="touch"
          onClick={resend}
          disabled={busy !== null || left > 0}
        >
          {busy === "sending" ? <Spinner /> : null}
          {left > 0 ? `Resend in ${left}s` : "Resend code"}
        </Button>
      </div>
    </form>
  );
}
