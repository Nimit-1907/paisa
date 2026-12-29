"use client";

import * as React from "react";

import { toast } from "@/lib/toast";

type SheetProps = { open: boolean; onOpenChange: (open: boolean) => void };

/**
 * A sheet whose code comes after the screen it opens from.
 *
 * A screen is opened to be read, and its forms are most of its JavaScript.
 * The code is fetched in the first idle moment, so by the time a thumb
 * reaches the button it is there; a tap that beats it waits for the file and
 * then opens. Once opened it stays, so it can animate shut and keep what was
 * typed.
 *
 * Not `next/dynamic`: that keeps a failed fetch, and throws it at the whole
 * screen. Here the sheet shuts with a message and the next tap tries again.
 */
export function lazySheet<Props extends SheetProps>(
  load: () => Promise<React.ComponentType<Props>>,
) {
  let loaded: React.ComponentType<Props> | null = null;
  const fetchCode = async () => {
    loaded ??= await load();
  };

  return function LazySheet(props: Props) {
    const { open, onOpenChange } = props;
    const [wanted, setWanted] = React.useState(open);
    const [, setArrived] = React.useState(false);
    if (open && !wanted) setWanted(true);

    const close = React.useRef(onOpenChange);
    close.current = onOpenChange;

    React.useEffect(() => {
      // Only a head start: the tap fetches it again and says if it cannot.
      const early = () => void fetchCode().catch(() => undefined);
      if (typeof window.requestIdleCallback === "function") {
        const id = window.requestIdleCallback(early, { timeout: 3000 });
        return () => window.cancelIdleCallback(id);
      }
      const id = window.setTimeout(early, 800);
      return () => window.clearTimeout(id);
    }, []);

    React.useEffect(() => {
      if (!open || loaded) return;
      let current = true;
      fetchCode().then(
        () => {
          if (current) setArrived(true);
        },
        (thrown: unknown) => {
          if (!current) return;
          console.error("[sheet]", thrown);
          toast.error("Could not open that. Check your connection");
          close.current(false);
        },
      );
      return () => {
        current = false;
      };
    }, [open]);

    const Sheet = loaded;
    return wanted && Sheet ? <Sheet {...props} /> : null;
  };
}
