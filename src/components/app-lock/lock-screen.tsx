"use client";

import * as React from "react";

import { Loader2 } from "@/components/icons";

import { unlockApp } from "@/actions/app-lock";
import { signOut } from "@/actions/auth";
import { BrandMark } from "@/components/shared/brand-mark";
import { PinKeypad } from "@/components/shared/amount-keypad";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The lock screen: the mark, a row of dots, the pad. It finishes on the last
 * digit. Five wrong tries and the pad goes: only signing in again with the
 * password opens Paisa, which is also the way back for a forgotten PIN.
 *
 * A physical keyboard types into it too.
 */
export function LockScreen({
  length,
  signedOut: startSignedOut = false,
  onUnlocked,
}: {
  length: number;
  signedOut?: boolean;
  onUnlocked: () => void;
}) {
  const [pin, setPin] = React.useState("");
  const [checking, setChecking] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [signedOut, setSignedOut] = React.useState(startSignedOut);
  const [leaving, startLeaving] = React.useTransition();
  // What has been typed, read by key presses that land before a re-render.
  const pinRef = React.useRef("");
  const put = React.useCallback((next: string) => {
    pinRef.current = next;
    setPin(next);
  }, []);

  const check = React.useCallback(
    async (entered: string) => {
      setChecking(true);
      try {
        const result = await unlockApp({ pin: entered });
        if (!result.ok) {
          setMessage(result.error);
          put("");
          return;
        }
        const outcome = result.data;
        if (outcome.unlocked) {
          onUnlocked();
          return;
        }
        put("");
        if ("signedOut" in outcome) {
          setSignedOut(true);
          return;
        }
        setMessage(
          outcome.left === 1
            ? "Wrong PIN. 1 try left before you have to sign in again."
            : `Wrong PIN. ${outcome.left} tries left.`,
        );
      } catch (thrown) {
        console.error("[app-lock]", thrown);
        put("");
        setMessage(
          "Could not check the PIN. Check your connection and try again.",
        );
      } finally {
        setChecking(false);
      }
    },
    [onUnlocked, put],
  );

  const add = React.useCallback(
    (digit: string) => {
      if (checking || signedOut) return;
      const current = pinRef.current;
      if (current.length >= length) return;
      const next = current + digit;
      setMessage(null);
      put(next);
      // Outside the state updater, which React may run twice: a check made
      // there would count one wrong PIN as two tries.
      if (next.length === length) void check(next);
    },
    [check, checking, length, put, signedOut],
  );

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        add(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        put(pinRef.current.slice(0, -1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [add, put]);

  return (
    <div className="bg-background flex min-h-dvh flex-col items-center justify-between pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex w-full max-w-xs flex-col items-center gap-4 px-6 text-center">
        <BrandMark className="size-12" />
        <div className="space-y-1">
          <h1 className="text-xl font-extrabold">Paisa is locked</h1>
          <p className="text-text-secondary text-sm">
            {signedOut
              ? "Too many wrong tries. Sign in again with your password to open it."
              : "Enter your PIN to open it."}
          </p>
        </div>

        {signedOut ? null : (
          <div
            role="img"
            aria-label={`${pin.length} of ${length} digits entered`}
            className="flex h-6 items-center gap-3"
          >
            {checking ? (
              <Loader2
                className="text-text-secondary size-5 animate-spin"
                aria-hidden="true"
              />
            ) : (
              Array.from({ length }, (_, index) => (
                <span
                  key={index}
                  className={cn(
                    "size-3 rounded-full border-2 border-text",
                    index < pin.length ? "bg-text" : "bg-transparent",
                  )}
                />
              ))
            )}
          </div>
        )}

        <p role="alert" className="text-expense min-h-10 text-sm">
          {message}
        </p>
      </div>

      <div className="w-full max-w-xs space-y-3 px-6">
        {signedOut ? null : (
          <PinKeypad
            disabled={checking}
            onDigit={add}
            onBack={() => put(pinRef.current.slice(0, -1))}
            onClear={() => put("")}
          />
        )}
        <Button
          variant={signedOut ? "default" : "ghost"}
          size="touch"
          className="w-full"
          disabled={leaving}
          onClick={() => startLeaving(() => signOut())}
        >
          {signedOut ? "Sign in again" : "Forgot PIN? Sign in again"}
        </Button>
      </div>
    </div>
  );
}
