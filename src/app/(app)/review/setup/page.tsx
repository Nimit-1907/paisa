import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { SmsSetup } from "@/components/review/sms-setup";
import { getSmsSetup } from "@/lib/queries/sms";

export const metadata: Metadata = { title: "Bank SMS" };

export default async function SmsSetupPage() {
  const setup = await getSmsSetup();

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/review", label: "To review" }}
        title="Bank SMS"
        description="How they reach To review"
      />
      <SmsSetup token={setup.token} lastReceivedAt={setup.lastReceivedAt} />
    </PageShell>
  );
}
