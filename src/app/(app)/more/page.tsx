import type { Metadata } from "next";

import { MoreScreen } from "@/components/more/more-screen";
import { InstallButton } from "@/components/pwa/install-button";

export const metadata: Metadata = { title: "More" };

export default function MorePage() {
  return (
    <MoreScreen>
      {/* Theme and Sign out are in Settings alone. Install is here because
          it is about the app on this device, not the account. */}
      <div className="mt-4">
        <InstallButton />
      </div>
    </MoreScreen>
  );
}
