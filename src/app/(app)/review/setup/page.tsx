import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { SmsSetup } from "@/components/review/sms-setup";
import { getSmsSetup } from "@/lib/queries/sms";

export const metadata: Metadata = { title: "Bank SMS" };

/** Opened from More, so no way back is drawn unless To review sent you. */
export default async function SmsSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const [setup, { from }] = await Promise.all([getSmsSetup(), searchParams]);

  return (
    <PageShell>
      <PageHeader
        back={
          from === "review"
            ? { href: "/review", label: "To review" }
            : undefined
        }
        title="Bank SMS"
      />
      <SmsSetup token={setup.token} lastReceivedAt={setup.lastReceivedAt} />
    </PageShell>
  );
}
