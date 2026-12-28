"use client";

import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTRPC } from "@/lib/trpc/client";
import { showError } from "@/lib/use-track";

/** Temporary, for trying notifications out on a phone. */
export function TestNotification() {
	const trpc = useTRPC();
	const { data } = useSuspenseQuery(trpc.reminders.get.queryOptions());
	const [text, setText] = useState("Time to take a step forward");
	const [minutes, setMinutes] = useState("1");
	const send = useMutation(
		trpc.reminders.testLater.mutationOptions({
			onSuccess: (_, sent) =>
				toast(
					sent.minutes
						? `It’ll go off in ${sent.minutes} min. You can lock your phone.`
						: "Sent. It should show up in a few seconds.",
				),
			onError: showError,
		}),
	);
	if (!data.devices.some((d) => d.reminder)) return null;

	return (
		<form
			className="mt-10 grid max-w-md gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				send.mutate({ text, minutes: Number(minutes) });
			}}
		>
			<h3>Test a notification</h3>
			<div className="grid gap-1.5">
				<label htmlFor="test-text">What it says</label>
				<Input
					id="test-text"
					value={text}
					onChange={(event) => setText(event.target.value)}
					maxLength={100}
					required
				/>
			</div>
			<div className="grid gap-1.5">
				<label htmlFor="test-minutes">Minutes from now, 0 to 60</label>
				<Input
					id="test-minutes"
					type="number"
					inputMode="numeric"
					min={0}
					max={60}
					value={minutes}
					onChange={(event) => setMinutes(event.target.value)}
					required
				/>
			</div>
			<Button type="submit" disabled={send.isPending}>
				Start the timer
			</Button>
		</form>
	);
}
