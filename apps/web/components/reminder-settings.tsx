"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTRPC } from "@/lib/trpc/client";
import { CANNOT_PUSH, usePush } from "@/lib/use-push";
import { showError } from "@/lib/use-track";

export function ReminderSettings() {
	const trpc = useTRPC();
	const { publicKey, supported, here, subscribe, refetch, ...data } = usePush();
	const [time, setTime] = useState(data.time ?? "20:00");
	const [subscribing, setSubscribing] = useState(false);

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

	if (!publicKey)
		return (
			<p className="mt-8">
				Reminders aren’t set up on this server yet. It needs push keys: see
				apps/api/.env.example.
			</p>
		);
	const devices = data.devices.filter((d) => d.reminder).length;
	const isOn = data.time !== null;
	const isOnHere = isOn && !!here?.reminder;

	async function save() {
		setSubscribing(true);
		try {
			const device = await subscribe();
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
			{!supported && <p className="mb-5">{CANNOT_PUSH}</p>}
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
						(isOnHere && time === data.time)
					}
				>
					{!isOn
						? "Turn on"
						: isOnHere
							? "Save time"
							: "Turn on for this device too"}
				</Button>
			</form>
			{isOn && (
				<div className="mt-6">
					<p role="status">
						On at {data.time}, on {devices}{" "}
						{devices === 1 ? "device" : "devices"}.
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

/** News of challenges, for this device only. Each challenge can be muted on its own page. */
export function ChallengeNews() {
	const trpc = useTRPC();
	const { publicKey, supported, here, subscribe, refetch } = usePush();
	const [subscribing, setSubscribing] = useState(false);
	const options = { onSuccess: refetch, onError: showError };
	const turnOn = useMutation(
		trpc.reminders.challengesOn.mutationOptions(options),
	);
	const turnOff = useMutation(
		trpc.reminders.challengesOff.mutationOptions(options),
	);
	if (!publicKey)
		return (
			<p className="mt-8">Notifications aren’t set up on this server yet.</p>
		);
	return (
		<div className="mt-8 max-w-md">
			{!supported && <p className="mb-5">{CANNOT_PUSH}</p>}
			<Button
				className="w-full"
				variant={here?.challenges ? "outline" : "default"}
				disabled={
					!supported || subscribing || turnOn.isPending || turnOff.isPending
				}
				onClick={async () => {
					if (here?.challenges)
						return turnOff.mutate({ endpoint: here.endpoint });
					setSubscribing(true);
					try {
						turnOn.mutate({ device: await subscribe() });
					} catch (error) {
						toast.error(
							error instanceof Error
								? error.message
								: "That didn’t work. Try again.",
						);
					}
					setSubscribing(false);
				}}
			>
				{here?.challenges
					? "Turn off on this device"
					: "Turn on for this device"}
			</Button>
		</div>
	);
}
