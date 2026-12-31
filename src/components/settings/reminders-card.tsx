"use client";

import * as React from "react";

import { Bell } from "@/components/icons";
import { PreferenceToggle } from "@/components/settings/preference-toggle";
import {
  type ReminderState,
  reminderState,
  turnOffReminders,
  turnOnReminders,
} from "@/lib/reminders/device";

const ABOUT =
  "At 9 am the day before a recurring or card bill is due. The name and amount show on your lock screen.";

const WHY_NOT: Partial<Record<ReminderState, string>> = {
  blocked:
    "Notifications are blocked for Paisa. Allow them in your browser or phone settings.",
  install:
    "On an iPhone, add Paisa to your Home Screen and turn this on from there",
  unsupported: "This browser cannot show notifications",
};

/**
 * Bill reminders, for this device. Only the browser knows whether they are
 * on here, so the switch waits for it, holding its place.
 */
export function RemindersCard({
  userId,
  publicKey,
}: {
  userId: string;
  publicKey: string;
}) {
  const [state, setState] = React.useState<ReminderState | null>(null);

  React.useEffect(() => {
    let here = true;
    const look = () =>
      reminderState(userId)
        .catch(() => "unsupported" as const)
        .then((next) => {
          if (here) setState(next);
        });
    void look();
    // Back from the phone's settings, where it may have been allowed.
    const onShow = () => {
      if (document.visibilityState === "visible") void look();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      here = false;
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [userId]);

  return (
    <PreferenceToggle
      // The switch keeps its own position, so a new answer is a new switch.
      key={state ?? "looking"}
      icon={Bell}
      label="Bill reminders"
      description={(state && WHY_NOT[state]) ?? ABOUT}
      enabled={state === "on"}
      disabled={state !== "on" && state !== "off"}
      onToggle={async (next) => {
        const result = next
          ? await turnOnReminders(userId, publicKey)
          : await turnOffReminders();
        // Refused for good: say where to change it.
        if (!result.ok && Notification.permission === "denied") {
          setState("blocked");
        }
        return result;
      }}
    />
  );
}
