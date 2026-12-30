"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "@/lib/toast";

import { requestPasswordReset } from "@/actions/auth";
import { CodeStep } from "@/components/auth/code-step";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { type ResetRequestInput, resetRequestSchema } from "@/lib/schemas/auth";

export function ForgotPasswordForm() {
  const router = useRouter();
  const [sentTo, setSentTo] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetRequestInput>({
    resolver: zodResolver(resetRequestSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    const result = await requestPasswordReset(values);

    if (!result.ok) {
      if (result.field === "email") {
        setError("email", { message: result.error });
      }
      toast.error(result.error);
      return;
    }

    setSentTo(values.email);
  });

  if (sentTo) {
    return (
      <CodeStep
        email={sentTo}
        purpose="recovery"
        onResend={() => requestPasswordReset({ email: sentTo })}
        onChangeEmail={() => setSentTo(null)}
        onVerified={() => {
          router.replace("/reset-password");
          router.refresh();
        }}
      >
        No code? Check spam. We only send one if that address has an account.
      </CodeStep>
    );
  }

  return (
    <form
      // Before React hydrates, a submit falls back to the browser, which
      // defaults to GET, and a GET puts the password in the URL, where it
      // lands in history and in the server log.
      method="post"
      onSubmit={onSubmit}
      className="space-y-4"
      noValidate
    >
      <FormRow id="email" label="Email" error={errors.email?.message} required>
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

      <Button
        type="submit"
        size="touch"
        className="w-full"
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <>
            <Spinner />
            Sending…
          </>
        ) : (
          "Send code"
        )}
      </Button>
    </form>
  );
}
