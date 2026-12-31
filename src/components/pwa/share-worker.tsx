"use client";

import * as React from "react";

import { dropStaleReceipts } from "@/lib/receipt/held";
import { wantsReader } from "@/lib/receipt/reader-ready";

/** After the screen the person opened Paisa for has loaded. */
const FETCH_AFTER_MS = 3000;

/**
 * Keeps the worker that receives shares in place (public/sw.js).
 *
 * It catches a picture shared from a payment app and does nothing else:
 * Paisa works online only, and no page is ever served from a cache.
 *
 * In the installed app it also downloads the receipt reader, once and out of
 * the way: 4.4 MB is a long wait when it starts with a receipt in hand.
 */
export function ShareWorker() {
  React.useEffect(() => {
    if (!("serviceWorker" in navigator) || !("caches" in window)) return;

    const failed = (thrown: unknown) => console.error("[share]", thrown);
    let timer = 0;
    // One left waiting at the sign-in or the lock goes when its time is up,
    // and not only the next time Paisa is opened.
    const tidy = async () => {
      const left = await dropStaleReceipts();
      window.clearTimeout(timer);
      if (left !== null) {
        timer = window.setTimeout(() => void tidy().catch(failed), left + 1000);
      }
    };

    // Without it the app works, and a shared picture asks to be sent again.
    navigator.serviceWorker.register("/sw.js").then(tidy).catch(failed);
    return () => window.clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    // A shared receipt is starting the reader itself.
    if (!wantsReader() || window.location.pathname === "/share") return;
    const later = window.setTimeout(() => {
      import("@/lib/receipt/read")
        .then(({ fetchReader }) => fetchReader())
        .catch((thrown: unknown) => console.error("[share]", thrown));
    }, FETCH_AFTER_MS);
    return () => window.clearTimeout(later);
  }, []);

  return null;
}
