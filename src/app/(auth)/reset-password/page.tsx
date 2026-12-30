import type { Metadata } from "next";

import Link from "next/link";

import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New password" };

export default async function ResetPasswordPage() {
  // The emailed code signs the user in on /forgot-password. No session here
  // means it has run out since, or someone wandered in directly.
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AuthCard
        title="Start with a new code"
        description="To choose a new password, first enter the code we email you."
        footer={
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center text-text font-semibold underline underline-offset-4"
          >
            Back to sign in
          </Link>
        }
      >
        <Button asChild size="touch" className="w-full">
          <Link href="/forgot-password">Get a code</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      description={`Signed in as ${user.email}. Pick something you have not used here before.`}
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
