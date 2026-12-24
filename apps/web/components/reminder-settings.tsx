"use client";

import {
	useMutation,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTRPC } from "@/lib/trpc/client";
import { showError } from "@/lib/use-track";

const currentDevice = async () =>
	(
		await navigator.serviceWorker.getRegistration()
	)?.pushManager.getSubscription();

/** Asks for permission and signs this browser up with its push service. */
async function subscribe(publicKey: string, known: string[]) {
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

export function ReminderSettings() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const { data } = useSuspenseQuery(trpc.reminders.get.queryOptions());
	const [time, setTime] = useState(data.time ?? "20:00");
	const [supported, setSupported] = useState(true);
	const [endpoint, setEndpoint] = useState<string>();
	const [subscribing, setSubscribing] = useState(false);

	useEffect(() => {
		if (!("serviceWorker" in navigator && "PushManager" in window))
			setSupported(false);
		else currentDevice().then((device) => setEndpoint(device?.endpoint));
	}, []);

	const refetch = () =>
		queryClient.invalidateQueries({ queryKey: trpc.reminders.get.queryKey() });
	const options = { onSuccess: refetch, onError: showError };
	const turnOn = useMutation(trpc.reminders.turnOn.mutationOptions(options));
	const turnOff = useMutation(trpc.reminders.turnOff.mutationOptions(options));
	const test = useMutation(
		trpc.reminders.test.mutationOptions({
			onSuccess: () => toast("Sent. It should show up in a few seconds."),
			onError: (error) => {
				showError(error);
				refetch(); // a device that's gone has just been removed
			},
		}),
	);

	if (!data.publicKey)
		return (
			<p className="mt-8">
				Reminders aren’t set up on this server yet. It needs push keys: see
				apps/api/.env.example.
			</p>
		);
	const { publicKey, endpoints } = data;
	const isOn = data.time !== null;
	const here = !!endpoint && endpoints.includes(endpoint);

	async function save() {
		setSubscribing(true);
		try {
			const device = await subscribe(publicKey ?? "", endpoints);
			setEndpoint(device.endpoint);
			const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
			turnOn.mutate(
				{ time, timeZone, device },
				{ onSuccess: () => toast(`You’ll hear at ${time} if it’s a zero`) },
			);
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "That didn’t work. Try again.",
			);
		}
		setSubscribing(false);
	}

	return (
		<div className="mt-8 max-w-md">
			{!supported && (
				<p className="mb-5">
					This browser can’t show notifications. On an iPhone or iPad, use
					Share, then Add to Home Screen, and open the app from there.
				</p>
			)}
			<form
				className="grid gap-5"
				onSubmit={(event) => {
					event.preventDefault();
					save();
				}}
			>
				<div className="grid gap-1.5">
					<label htmlFor="reminder-time">Remind me at</label>
					<Input
						id="reminder-time"
						type="time"
						value={time}
						onChange={(event) => setTime(event.target.value)}
						required
					/>
				</div>
				<Button
					type="submit"
					disabled={
						!supported ||
						subscribing ||
						turnOn.isPending ||
						(here && time === data.time)
					}
				>
					{!isOn
						? "Turn on"
						: here
							? "Save time"
							: "Turn on for this device too"}
				</Button>
			</form>
			{isOn && (
				<div className="mt-6">
					<p role="status">
						On at {data.time}, on {endpoints.length}{" "}
						{endpoints.length === 1 ? "device" : "devices"}.
					</p>
					<div className="mt-2 flex gap-5">
						<Button
							variant="link"
							disabled={test.isPending}
							onClick={() => test.mutate()}
						>
							Send a test
						</Button>
						<Button
							variant="link"
							disabled={turnOff.isPending}
							onClick={() => turnOff.mutate()}
						>
							Turn off everywhere
						</Button>
					</div>
				</div>
			)}
		</div>
	);
}
