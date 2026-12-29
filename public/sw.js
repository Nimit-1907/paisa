/*
 * Receives what the phone's share sheet sends, and nothing else.
 *
 * Paisa is online only: this answers one request, the share target's POST,
 * and never keeps a page or a file of the app. A shared picture is held in
 * one cache entry until /share reads it, which deletes it
 * (src/lib/receipt/held.ts). It is not sent to the server.
 *
 * Earlier versions installed a caching worker at this path. Browsers that
 * still have it pick this one up, and its caches are deleted here.
 */
const CACHE = "paisa-share";
const KEY = "/share/held";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
        )
      )
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "POST") return;
  if (new URL(request.url).pathname !== "/share/receive") return;
  event.respondWith(receive(request));
});

async function receive(request) {
  let next = "/share?again=1";
  try {
    const form = await request.formData();
    const picture = form.get("receipt");

    // The picture first: some apps send a line of advertising with it.
    if (picture instanceof File && picture.size > 0) {
      const cache = await caches.open(CACHE);
      await cache.put(
        KEY,
        new Response(picture, {
          headers: {
            "content-type": picture.type,
            "x-held-at": String(Date.now()),
          },
        })
      );
      next = "/share?receipt=1";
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
