"use client";

import * as React from "react";

import { dropStaleReceipt } from "@/lib/receipt/held";

/**
 * Keeps the worker that receives shares in place (public/sw.js).
 *
 * It catches a picture shared from a payment app and does nothing else:
 * Paisa works online only, and no page is ever served from a cache.
 */
export function ShareWorker() {
  React.useEffect(() => {
    if (!("serviceWorker" in navigator) || !("caches" in window)) return;

    // Without it the app works, and a shared picture asks to be sent again.
    navigator.serviceWorker
      .register("/sw.js")
      .then(dropStaleReceipt)
      .catch((thrown: unknown) => console.error("[share]", thrown));
  }, []);

  return null;
}
