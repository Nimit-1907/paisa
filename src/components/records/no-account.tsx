import Link from "next/link";

import { Wallet } from "@/components/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

/** Where a share lands when there is no account to save it to. */
export function NoAccount() {
  return (
    <EmptyState
      icon={Wallet}
      title="Add an account first"
      description="Every record belongs to one. Then share the payment again."
      action={
        <Button asChild size="main">
          <Link href="/accounts">Go to Accounts</Link>
        </Button>
      }
    />
  );
}
