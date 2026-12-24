// Shows the evening reminder. Nothing is cached: the app always loads from the network.
self.addEventListener("push", (event) => {
	const { title, body } = event.data.json();
	event.waitUntil(
		self.registration.showNotification(title, {
			body,
			icon: "/icon-192.png",
			tag: "reminder", // a new one replaces the last
		}),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	event.waitUntil(self.clients.openWindow("/app"));
});
