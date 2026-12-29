"use client";

import * as React from "react";

import { Loader2, LogOut } from "@/components/icons";

import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";

/** Sign out. Not red: it loses nothing, and red says money or danger. */
export function SignOutButton({ className }: { className?: string }) {
  const [pending, startTransition] = React.useTransition();

  return (
    <Button
      type="button"
      variant="secondary"
      size="touch"
      className={className}
      disabled={pending}
      onClick={() => startTransition(() => signOut())}
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <LogOut className="size-4" aria-hidden="true" />
      )}
      Sign out
    </Button>
  );
}
