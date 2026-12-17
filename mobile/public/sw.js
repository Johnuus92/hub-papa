/* Service worker dell'app iPhone: mostra le notifiche push (anche ad app chiusa) e apre la pagina giusta al tocco. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { title: "Hub", body: event.data ? event.data.text() : "" };
  }
  const title = d.title || "Hub";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: d.body || "",
      tag: d.tag || undefined,
      icon: "/app-192.png",
      badge: "/app-192.png",
      data: { url: d.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of wins) {
        // app già aperta: le si chiede di andare alla pagina (la navigazione interna la gestisce l'app)
        w.postMessage({ type: "hub-open", url });
        if ("focus" in w) return w.focus();
      }
      return self.clients.openWindow(url);
    })(),
  );
});
