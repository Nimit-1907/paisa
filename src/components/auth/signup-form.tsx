"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "@/lib/toast";

import { resendConfirmation, signUp } from "@/actions/auth";
import { CodeStep } from "@/components/auth/code-step";
import { PasswordHints } from "@/components/auth/password-hints";
import { Button } from "@/components/ui/button";
import { FormRow, PasswordInput } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { type SignUpInput, signUpSchema } from "@/lib/schemas/auth";

export function SignupForm({
  children,
}: {
  /** Other ways in, under the form. Gone once a code is asked for. */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [sentTo, setSentTo] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { displayName: "", email: "", password: "" },
  });

  const password = watch("password") ?? "";

  const onSubmit = handleSubmit(async (values) => {
    const result = await signUp(values);

    if (!result.ok) {
      if (
        result.field === "email" ||
        result.field === "password" ||
        result.field === "displayName"
      ) {
        setError(result.field, { message: result.error });
      }
      toast.error(result.error);
      return;
    }

    if (result.data.needsEmailConfirmation) {
      setSentTo(result.data.email);
      return;
    }

    // Confirmations switched off (or already confirmed): straight in.
    toast.success("Welcome to Paisa");
    router.replace("/onboarding");
    router.refresh();
  });

  if (sentTo) {
    return (
      <CodeStep
        email={sentTo}
        purpose="signup"
        onResend={() => resendConfirmation({ email: sentTo })}
        onChangeEmail={() => setSentTo(null)}
        onVerified={() => {
          toast.success("Welcome to Paisa");
          router.replace("/onboarding");
          router.refresh();
        }}
      >
        No code? Check spam. If you already have an account, sign in instead.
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
          id="displayName"
          label="Your name"
          error={errors.displayName?.message}
          hint="You can add this later in Settings."
        >
          {(field) => (
            <Input
              {...field}
              {...register("displayName")}
              autoComplete="name"
              placeholder="Aarav"
            />
          )}
        </FormRow>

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

        <div>
          <FormRow
            id="password"
            label="Password"
            error={errors.password?.message}

            required
          >
            {(field) => (
              <PasswordInput
                {...field}
                {...register("password")}
                autoComplete="new-password"
                placeholder="••••••••"
              />
            )}
          </FormRow>

          {/* The checklist replaces the old static "At least 8 characters"
            hint: same rule, but it ticks itself off as you type. */}
          <PasswordHints value={password} />
        </div>

        <Button
          type="submit"
          size="touch"
          className="w-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Spinner />
              Creating account…
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>
      {children}
    </>
  );
}
