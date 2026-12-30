import type { Metadata } from "next";

import Link from "next/link";

import { AuthCard } from "@/components/auth/auth-card";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import { googleSignInEnabled } from "@/lib/oauth";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  // Reading the request makes this page render per request, like login,
  // so the Google flag below is read at request time on both.
  const { next } = await searchParams;

  return (
    <AuthCard
      title="Start tracking"
      description="Expenses, income and budgets in one place. Free, and yours alone."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center text-text font-semibold underline underline-offset-4"
          >
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm>
        {googleSignInEnabled(process.env.AUTH_GOOGLE) ? (
          <GoogleSignIn next={next} />
        ) : null}
      </SignupForm>
    </AuthCard>
  );
}
