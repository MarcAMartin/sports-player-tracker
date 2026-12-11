// StatLine's service worker: shows alerts pushed by the server (Web Push), even with no StatLine
// tab open, and opens the right page on tap. Phones need it to show notifications at all.
// No caching.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { title: "StatLine", body: e.data ? e.data.text() : "" };
  }
  const title = data.title || "StatLine";
  e.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag,
      renotify: !!data.tag,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(url).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

// The browser renewed the subscription: drop the old one; the page registers the new one on its next visit.
self.addEventListener("pushsubscriptionchange", (e) => {
  const old = e.oldSubscription;
  if (old) e.waitUntil(fetch("/api/webpush/unregister", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: old.endpoint }) }).catch(() => {}));
});
