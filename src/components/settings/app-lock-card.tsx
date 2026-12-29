"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Loader2, Lock } from "@/components/icons";
import { toast } from "@/lib/toast";

import { removeAppPin, setAppPin, type PinOutcome } from "@/actions/app-lock";
import { Button } from "@/components/ui/button";
import { FormRow, PasswordInput } from "@/components/ui/form-row";

type Mode = "set" | "change" | "off";

/**
 * App lock, collapsed until asked for, like the password card above it.
 *
 * Changing or removing the PIN asks for the current one, unless the person
 * signed in within the last ten minutes: that is the way back from a
 * forgotten PIN (sign in again, then set a new one here).
 */
export function AppLockCard({
  enabled,
  length,
  recentSignIn,
}: {
  enabled: boolean;
  length: number;
  recentSignIn: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<Mode | null>(null);
  const [current, setCurrent] = React.useState("");
  const [pin, setPin] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errorField, setErrorField] = React.useState<string | null>(null);

  const needsCurrent = enabled && !recentSignIn;

  function open(next: Mode | null) {
    setCurrent("");
    setPin("");
    setConfirm("");
    setError(null);
    setErrorField(null);
    setMode(next);
  }

  /** A wrong current PIN counts against the same five tries as the lock. */
  function readOutcome(outcome: PinOutcome): boolean {
    if (outcome.unlocked) return true;
    if ("signedOut" in outcome) {
      toast.error("Too many wrong PINs. Sign in again with your password.");
      router.refresh();
      return false;
    }
    setCurrent("");
    setErrorField("current");
    setError(
      outcome.left === 1
        ? "That is not your PIN. 1 try left before you have to sign in again."
        : `That is not your PIN. ${outcome.left} tries left.`,
    );
    return false;
  }

  async function submit() {
    if (!mode) return;
    setSaving(true);
    setError(null);
    setErrorField(null);

    try {
      const result =
        mode === "off"
          ? await removeAppPin({ current: needsCurrent ? current : undefined })
          : await setAppPin({
              pin,
              confirm,
              current: needsCurrent ? current : undefined,
            });

      if (!result.ok) {
        setError(result.error);
        setErrorField(result.field ?? null);
        return;
      }
      if (!readOutcome(result.data)) return;

      toast.success(
        mode === "off"
          ? "App lock is off"
          : mode === "set"
            ? "App lock is on"
            : "PIN changed",
      );
      open(null);
      router.refresh();
    } catch (thrown) {
      console.error("[settings]", thrown);
      const message = "Could not save. Check your connection and try again.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (field: string) =>
    errorField === field ? (error ?? undefined) : undefined;

  const pinProps = {
    inputMode: "numeric" as const,
    pattern: "[0-9]*",
    maxLength: 6,
    autoComplete: "off",
  };

  return (
    <section className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">App lock</h3>
          <p className="text-text-secondary text-sm">
            {enabled
              ? `On. Your ${length}-digit PIN is asked for when Paisa opens and after 5 minutes without use.`
              : "Ask for a PIN when Paisa opens and after 5 minutes without use."}
          </p>
        </div>

        {mode ? (
          <Button variant="secondary" size="touch" onClick={() => open(null)}>
            Cancel
          </Button>
        ) : enabled ? (
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="touch"
              onClick={() => open("change")}
            >
              Change PIN
            </Button>
            <Button
              variant="secondary"
              size="touch"
              onClick={() => open("off")}
            >
              Turn off
            </Button>
          </div>
        ) : (
          <Button variant="secondary" size="touch" onClick={() => open("set")}>
            <Lock className="size-4" aria-hidden="true" />
            Turn on
          </Button>
        )}
      </div>

      {mode ? (
        <form
          className="mt-4 space-y-4 border-t pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {needsCurrent ? (
            <FormRow
              id="current-pin"
              label="Current PIN"
              error={fieldError("current")}
              required
            >
              {(props) => (
                <PasswordInput
                  {...props}
                  {...pinProps}
                  value={current}
                  onChange={(event) =>
                    setCurrent(event.target.value.replace(/\D/g, ""))
                  }
                />
              )}
            </FormRow>
          ) : null}

          {mode === "off" ? null : (
            <>
              <FormRow
                id="new-pin"
                label={mode === "set" ? "PIN" : "New PIN"}
                hint="4 to 6 digits."
                error={fieldError("pin")}
                required
              >
                {(props) => (
                  <PasswordInput
                    {...props}
                    {...pinProps}
                    value={pin}
                    onChange={(event) =>
                      setPin(event.target.value.replace(/\D/g, ""))
                    }
                  />
                )}
              </FormRow>
              <FormRow
                id="confirm-pin"
                label={mode === "set" ? "Repeat the PIN" : "Repeat the new PIN"}
                error={fieldError("confirm")}
                required
              >
                {(props) => (
                  <PasswordInput
                    {...props}
                    {...pinProps}
                    value={confirm}
                    onChange={(event) =>
                      setConfirm(event.target.value.replace(/\D/g, ""))
                    }
                  />
                )}
              </FormRow>
            </>
          )}

          {error && !errorField ? (
            <p role="alert" className="text-expense text-sm">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            size="touch"
            className="w-full"
            variant={mode === "off" ? "destructive" : "default"}
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            {mode === "off"
              ? "Turn off app lock"
              : mode === "set"
                ? "Turn on app lock"
                : "Change PIN"}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
