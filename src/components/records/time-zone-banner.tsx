"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Globe2 } from "@/components/icons";
import { toast } from "@/lib/toast";

import { setTimeZone } from "@/actions/profile";
import { Button } from "@/components/ui/button";
import {
  describeTimeZone,
  deviceTimeZone,
  sameClockNow,
} from "@/lib/time-zones";

/** Per device and per pair, so travelling somewhere new asks again. */
function keptKey(saved: string, device: string) {
  return `paisa:time-zone-kept:${saved}:${device}`;
}

/**
 * Offers this device's time zone when it differs from the saved one.
 *
 * Every account used to be on India time, and someone elsewhere would never
 * think to look in Settings for why dinner was filed under tomorrow. Asked
 * once per device: Keep is remembered here, Switch saves it everywhere.
 *
 * Decided after mount, because the server cannot know the device's zone and
 * a banner that appeared only on the client would not match its markup.
 */
export function TimeZoneBanner({ saved }: { saved: string }) {
  const router = useRouter();
  const [device, setDevice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    const zone = deviceTimeZone();
    if (!zone || sameClockNow(zone, saved)) return;
    try {
      if (localStorage.getItem(keptKey(saved, zone))) return;
    } catch {
      // Private windows refuse storage; asking again is the only cost.
    }
    setDevice(zone);
  }, [saved]);

  if (!device) return null;

  const here = describeTimeZone(device);
  const there = describeTimeZone(saved);

  function keep() {
    try {
      localStorage.setItem(keptKey(saved, device!), "1");
    } catch {
      // As above: it will ask again next time.
    }
    setDevice(null);
  }

  async function switchZone() {
    setBusy(true);
    try {
      const result = await setTimeZone(device!);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Records now follow ${here.city} time`);
      setDevice(null);
      router.refresh();
    } catch {
      toast.error("Could not change the time zone. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Time zone"
      className="bg-surface border-hairline rounded-card flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Globe2
          className="text-text mt-0.5 size-4 shrink-0"
          aria-hidden="true"
        />
        <p className="text-text text-sm">
          This device is on {here.city} time ({here.offset}). Your records
          follow {there.city} time ({there.offset}).
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="touch" variant="outline" onClick={keep} disabled={busy}>
          Keep {there.city}
        </Button>
        <Button size="touch" onClick={() => void switchZone()} disabled={busy}>
          Use {here.city}
        </Button>
      </div>
    </section>
  );
}
