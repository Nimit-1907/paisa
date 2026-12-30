"use client";

import * as React from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "@/lib/toast";

import { resendConfirmation, signIn } from "@/actions/auth";
import { CodeStep } from "@/components/auth/code-step";
import {
  rememberEmail,
  emailToRestore,
  rememberedEmail,
} from "@/components/auth/remembered-email";
import { FormRow, PasswordInput } from "@/components/ui/form-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { type SignInInput, signInSchema } from "@/lib/schemas/auth";

export function LoginForm({
  next,
  children,
}: {
  next?: string;
  /** Other ways in, under the form. Gone once a code is asked for. */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  /** Set when the password was right but the email was never confirmed. */
  const [confirming, setConfirming] = React.useState<{
    email: string;
    next: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "", next },
  });

  /**
   * Fill in the address this browser used last.
   *
   * In an effect rather than as a default value: `localStorage` does not
   * exist while this renders on the server, and seeding the form from it
   * during the first client render would be a hydration mismatch. The cost
   * is one frame with an empty field, which nobody can act on anyway.
   *
   * Focus goes to the password when there is an email to come back to,
   * which is the field that person was going to fill in either way.
   */
  React.useEffect(() => {
    const field = document.getElementById("email");
    const restore = emailToRestore({
      remembered: rememberedEmail(),
      // Read from the DOM, not the form: before hydration the browser took
      // the keystrokes and react-hook-form has not seen them.
      current: field instanceof HTMLInputElement ? field.value : "",
      typing: document.activeElement === field,
    });
    if (!restore) return;

    setValue("email", restore);
    setFocus("password");
  }, [setFocus, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    const result = await signIn({ ...values, next });

    if (!result.ok) {
      if (result.field === "email" || result.field === "password") {
        setError(result.field, { message: result.error });
      }
      toast.error(result.error);
      return;
    }

    rememberEmail(values.email);

    if (result.data.needsCode) {
      setConfirming({ email: values.email, next: result.data.next });
      return;
    }

    // router.refresh() so the layouts above re-read the new session cookie
    // before the records page renders against it.
    router.replace(result.data.next);
    router.refresh();
  });

  if (confirming) {
    return (
      <CodeStep
        email={confirming.email}
        purpose="signup"
        onResend={() => resendConfirmation({ email: confirming.email })}
        onChangeEmail={() => setConfirming(null)}
        onVerified={() => {
          router.replace(confirming.next);
          router.refresh();
        }}
      >
        Your email is not confirmed yet. No code? Check spam.
      </CodeStep>
    );
  }

  return (
    <>
      <form
        // Before React hydrates, a submit falls back to the browser, which
        // defaults to GET, and a GET puts the password in the URL, where it
        // lands in history and in the server log.
        method="post"
        onSubmit={onSubmit}
        className="space-y-4"
        noValidate
      >
        <FormRow
          id="email"
          label="Email"
          error={errors.email?.message}
          required
        >
          {(field) => (
            <Input
              {...field}
              {...register("email")}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="you@example.com"
            />
          )}
        </FormRow>

        <FormRow
          id="password"
          label="Password"
          required
          error={errors.password?.message}
          action={
            <Link
              href="/forgot-password"
              className="text-text-secondary hoverable:text-text rounded-control -my-3 inline-flex min-h-11 items-center px-1 text-sm"
            >
              Forgot password?
            </Link>
          }
        >
          {(field) => (
            <PasswordInput
              {...field}
              {...register("password")}
              autoComplete="current-password"
              placeholder="••••••••"
            />
          )}
        </FormRow>

        <Button
          type="submit"
          size="touch"
          className="w-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Spinner />
              Signing in…
            </>
          ) : (
            "Sign in"
          )}
        </Button>
      </form>
      {children}
    </>
  );
}
