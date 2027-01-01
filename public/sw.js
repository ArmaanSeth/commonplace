// Shows the daily word when the push service delivers it, and opens the app when it is tapped.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {}
  event.waitUntil(
    self.registration.showNotification(message.title || "Word of the day", {
      body: message.body || "",
      icon: "/icons/192",
      // A newer word replaces an unread older one.
      tag: "daily-word",
      data: { url: message.url || "/today" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/today", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => "focus" in client);
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      if ("navigate" in open) await open.navigate(url);
    })(),
  );
});
