/*
 * Receives what the phone's share sheet sends, and shows bill reminders.
 *
 * Paisa is online only: this answers one request, the share target's POST,
 * and never keeps a page or a file of the app. A shared picture is held in
 * a cache entry of its own until /share reads it, which deletes it
 * (src/lib/receipt/held.ts). It is not sent to the server.
 *
 * Earlier versions installed a caching worker at this path. Browsers that
 * still have it pick this one up, and its caches are deleted here.
 */
const CACHE = "paisa-share";
const HELD = "/share/held/";

/** Each share has a number, and a later share a larger one. */
let lastShare = 0;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
        ),
      ),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "POST") return;
  if (new URL(request.url).pathname !== "/share/receive") return;
  event.respondWith(receive(request));
});

/**
 * Only the newest is wanted. A page still reading the one before has its own
 * entry, so tidying up after itself cannot take this one with it.
 */
async function dropBefore(cache, share) {
  for (const { url } of await cache.keys()) {
    const held = Number(new URL(url).pathname.slice(HELD.length));
    if (!(held >= share)) await cache.delete(url);
  }
}

async function receive(request) {
  let next = "/share?again=1";
  try {
    const form = await request.formData();
    const picture = form.get("receipt");

    // The picture first: some apps send a line of advertising with it.
    if (picture instanceof File && picture.size > 0) {
      lastShare = Math.max(Date.now(), lastShare + 1);
      const share = lastShare;
      const cache = await caches.open(CACHE);
      await cache.put(
        HELD + share,
        new Response(picture, {
          headers: {
            "content-type": picture.type,
            "x-held-at": String(Date.now()),
          },
        }),
      );
      next = `/share?receipt=${share}`;
      await dropBefore(cache, share);
    } else {
      const text = ["title", "text", "url"]
        .flatMap((key) => form.getAll(key))
        .filter((part) => typeof part === "string" && part.trim() !== "")
        .join(" ")
        .slice(0, 2000);
      if (text) next = `/share?${new URLSearchParams({ text })}`;
    }
  } catch (thrown) {
    console.error("[share]", thrown);
  }
  return Response.redirect(new URL(next, self.location.origin).href, 303);
}

/** A bill reminder, written by src/lib/reminders/message.ts. */
self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch (thrown) {
    console.error("[reminders]", thrown);
  }
  // Always shows something: a browser takes the permission away from a site
  // that receives a message and says nothing.
  event.waitUntil(
    self.registration.showNotification(
      message.title || "You have a bill due tomorrow",
      {
        body: message.body || "",
        tag: message.tag || "bills",
        icon: "/brand/icon-192.png",
        lang: "en-IN",
        data: { path: message.path || "/home" },
      }
    )
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const home = self.location.origin;
  let target = new URL(event.notification.data?.path || "/home", home);
  if (target.origin !== home) target = new URL("/home", home);
  // Not `navigate` on an open window: that one may hold a half-typed record.
  event.waitUntil(self.clients.openWindow(target.href));
});
