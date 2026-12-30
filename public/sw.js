// Installing the app should never fetch signed-in pages or cache a redirect
// to login. Only immutable, public build assets are shared across accounts.
const CACHE_NAME = "slo-v4";

self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith("slo-") && key !== CACHE_NAME);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => new Response(
      '<!DOCTYPE html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · Leadora</title><main style="font:18px system-ui;padding:2em;color:#403952;background:#fffaf5"><h1>You’re offline</h1><p>Reconnect to open your Leadora account and sync your schedule.</p><a href="">Try again</a></main></html>',
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
    )));
    return;
  }
  if (!url.pathname.startsWith("/_next/static/")) return;
  event.respondWith((async () => {
    const cached = await caches.match(request, { cacheName: CACHE_NAME }).catch(() => undefined);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && !response.redirected && response.headers.get("cache-control")?.includes("immutable")) {
      const copy = response.clone();
      await caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
    }
    return response;
  })());
});

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : { title: "Leadership OS", body: "You have a notification" };
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: data.url ? { url: data.url } : undefined,
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/dashboard";
  event.waitUntil(self.clients.openWindow(url));
});
