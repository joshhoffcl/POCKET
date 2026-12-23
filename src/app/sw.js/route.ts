/**
 * The service worker. It keeps two things: the offline page, and the public files that page needs. Pages, API
 * answers and everything else with someone's records in it are never stored.
 *
 * Each build has its own version, so browsers notice a new one. It waits until the person agrees to reload.
 */
const worker = String.raw`
const CACHE = "pocket-${process.env.NEXT_PUBLIC_BUILD}";
const OFFLINE = "/offline";

self.addEventListener("install", (event) => event.waitUntil((async () => {
  // Without cookies, so the stored page can't be anyone's.
  const page = await fetch(OFFLINE, { cache: "reload", credentials: "omit" });
  if (!page.ok || page.redirected) throw new Error("The offline page didn't load");
  const files = new Set((await page.clone().text()).match(/\/_next\/static\/[^"'\\\s<>)]+/g));
  const cache = await caches.open(CACHE);
  await Promise.all([cache.put(OFFLINE, page), cache.addAll([...files])]);
})()));

self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("pocket-") && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("message", (event) => {
  if (event.data === "update") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  if (request.mode === "navigate" && !pathname.endsWith("/export")) {
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE)) ?? Response.error()));
  } else if (pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((stored) => stored ?? fetch(request)));
  }
});
`;

export function GET() {
  return new Response(worker, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Content-Security-Policy": "default-src 'self'; script-src 'self'",
    },
  });
}
