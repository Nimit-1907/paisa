import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { SmsSetup } from "@/components/review/sms-setup";
import { getSmsSetup } from "@/lib/queries/sms";

export const metadata: Metadata = { title: "SMS forwarding" };

export default async function SmsSetupPage() {
  const setup = await getSmsSetup();

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/review", label: "To review" }}
        title="SMS forwarding"
        description="Bank SMS land in To review"
      />
      <SmsSetup token={setup.token} lastReceivedAt={setup.lastReceivedAt} />
    </PageShell>
  );
}
