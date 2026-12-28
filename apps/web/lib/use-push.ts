"use client";

import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTRPC } from "./trpc/client";

const canPush = () => "serviceWorker" in navigator && "PushManager" in window;

export const CANNOT_PUSH =
	"This browser can’t show notifications. On an iPhone or iPad, use Share, then Add to Home Screen, and open the app from there.";

const currentDevice = async () =>
	(
		await navigator.serviceWorker.getRegistration()
	)?.pushManager.getSubscription();

/** Asks for permission and signs this browser up with its push service. */
async function subscribe(publicKey: string, known: string[]) {
	if (!canPush()) throw new Error(CANNOT_PUSH);
	if ((await Notification.requestPermission()) !== "granted")
		throw new Error(
			"Notifications are blocked. Allow them for this site in your browser’s settings, then try again.",
		);
	await navigator.serviceWorker.register("/sw.js");
	const worker = await navigator.serviceWorker.ready;
	// One the server doesn't know may belong to old keys, and would block a new one.
	const old = await worker.pushManager.getSubscription();
	if (old && !known.includes(old.endpoint)) await old.unsubscribe();
	const { endpoint, keys } = (
		await worker.pushManager.subscribe({
			userVisibleOnly: true,
			applicationServerKey: publicKey,
		})
	).toJSON();
	if (!endpoint || !keys?.p256dh || !keys.auth)
		throw new Error("This browser didn’t set up notifications. Try another.");
	return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
}

/** What's turned on, on which devices, and a way to add this one. */
export function usePush() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const { data } = useSuspenseQuery(trpc.reminders.get.queryOptions());
	const [supported, setSupported] = useState(true);
	const [endpoint, setEndpoint] = useState<string>();

	useEffect(() => {
		if (!canPush()) setSupported(false);
		else currentDevice().then((device) => setEndpoint(device?.endpoint));
	}, []);

	return {
		...data,
		supported,
		/** This device, if it shows anything. */
		here: data.devices.find((d) => d.endpoint === endpoint),
		subscribe: async () => {
			const device = await subscribe(
				data.publicKey ?? "",
				data.devices.map((d) => d.endpoint),
			);
			setEndpoint(device.endpoint);
			return device;
		},
		refetch: () =>
			queryClient.invalidateQueries({
				queryKey: trpc.reminders.get.queryKey(),
			}),
	};
}
