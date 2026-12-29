// Shows the evening reminder and news of challenges. Nothing is cached: the app always loads from the network.
self.addEventListener("push", (event) => {
	const { title, body, path } = event.data.json();
	event.waitUntil(
		self.registration.showNotification(title, {
			body,
			icon: "/icon-192.png",
			// The small one in Android's status bar. Only its shape is used, and without it it's the browser's.
			badge: "/badge-96.png",
			data: path,
			// A new reminder replaces the last. News of challenges adds up.
			tag: path ? undefined : "reminder",
		}),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	event.waitUntil(self.clients.openWindow(event.notification.data ?? "/app"));
});
