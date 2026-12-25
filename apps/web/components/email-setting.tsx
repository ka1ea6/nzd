"use client";

import { useState } from "react";
import { describeError } from "@/components/auth-form";
import { Sheet } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

/** The email for getting back in. A new one is saved once the link sent to it is opened. */
export function EmailSetting({
	email,
	canMail,
}: {
	email: string | null;
	canMail: boolean;
}) {
	const [open, setOpen] = useState(false);
	const [sentTo, setSentTo] = useState<string>();
	const [error, setError] = useState<string>();
	const [pending, setPending] = useState(false);
	const action = email ? "Change email" : "Add an email";

	async function save(form: FormData) {
		setPending(true);
		setError(undefined);
		const newEmail = String(form.get("email")).trim();
		// Not `authClient.changeEmail`, which doesn't know our API wants the password too.
		const result = await authClient.$fetch("/change-email", {
			method: "POST",
			body: { newEmail, password: form.get("password") },
		});
		setPending(false);
		if (result.error) return setError(describeError(result.error));
		setSentTo(newEmail);
		setOpen(false);
	}

	return (
		<>
			<p className="wrap-anywhere mt-3 text-lg">
				{email ?? "So you can get back in if you forget your password."}
			</p>
			{sentTo && (
				<p role="status" className="wrap-anywhere mt-3">
					<b>Open the link we sent to {sentTo} to finish.</b> Nothing there?
					Check your spam. An email can only be on one account.
				</p>
			)}
			{canMail && (
				<Button className="mt-5" onClick={() => setOpen(true)}>
					{action}
				</Button>
			)}
			<Sheet
				open={open}
				onOpenChange={(next) => {
					setOpen(next);
					setError(undefined);
				}}
				title={action}
			>
				<form
					method="post"
					className="grid gap-5"
					onSubmit={(event) => {
						event.preventDefault();
						save(new FormData(event.currentTarget));
					}}
				>
					{error && (
						<p role="alert" className="font-bold text-destructive">
							{error}
						</p>
					)}
					<div className="grid gap-1.5">
						<label htmlFor="new-email">Email</label>
						<Input
							id="new-email"
							name="email"
							type="email"
							required
							maxLength={254}
							autoComplete="email"
						/>
					</div>
					<div className="grid gap-1.5">
						<label htmlFor="email-password">Your password</label>
						<Input
							id="email-password"
							name="password"
							type="password"
							required
							maxLength={128}
							autoComplete="current-password"
						/>
					</div>
					<Button type="submit" disabled={pending}>
						Send the link
					</Button>
				</form>
			</Sheet>
		</>
	);
}
