"use client";

import Link from "next/link";
import { useState } from "react";
import { describeError, quietLink } from "@/components/auth-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

/** Runs a form's call and keeps track of how it went. */
function useCall(
	call: (
		form: FormData,
	) => Promise<{ error: Parameters<typeof describeError>[0] | null }>,
) {
	const [state, setState] = useState<{
		error?: string;
		pending?: boolean;
		done?: boolean;
	}>({});
	return {
		...state,
		onSubmit: async (event: React.SubmitEvent<HTMLFormElement>) => {
			event.preventDefault();
			setState({ pending: true });
			const { error } = await call(new FormData(event.currentTarget));
			setState(error ? { error: describeError(error) } : { done: true });
		},
	};
}

/** Asks for a link to reset the password with. */
export function ForgotForm() {
	const { error, pending, done, onSubmit } = useCall((form) =>
		authClient.requestPasswordReset({
			email: String(form.get("email")).trim(),
		}),
	);
	return (
		<form method="post" className="grid gap-5" onSubmit={onSubmit}>
			<h1>Forgot your password?</h1>
			{done ? (
				// The same whether or not it has an account, so nobody can find out who does.
				<p role="status" className="text-lg">
					If that email is on an account, a link to pick a new password is on
					its way. It works for an hour.
				</p>
			) : (
				<>
					{error && (
						<p role="alert" className="font-bold text-destructive">
							{error}
						</p>
					)}
					<div className="grid gap-1.5">
						<label htmlFor="email">The email you added in Settings</label>
						<Input
							id="email"
							name="email"
							type="email"
							required
							maxLength={254}
							autoComplete="email"
						/>
					</div>
					<Button type="submit" disabled={pending}>
						Send me a link
					</Button>
				</>
			)}
			<p className="text-muted-foreground text-sm">
				<Link href="/sign-in" className={quietLink}>
					Back to log in
				</Link>
			</p>
		</form>
	);
}

/** Picks a new password, with the link from the email. */
export function ResetForm({ token }: { token: string }) {
	const { error, pending, done, onSubmit } = useCall((form) =>
		authClient.resetPassword({
			token,
			newPassword: String(form.get("password")),
		}),
	);
	if (done)
		return (
			<div className="grid justify-items-start gap-5">
				<h1>Password changed</h1>
				<p className="text-lg">
					You’re logged out everywhere, so log in again with the new one.
				</p>
				<Link href="/sign-in" className={buttonVariants()}>
					Log in
				</Link>
			</div>
		);
	return (
		<form method="post" className="grid gap-5" onSubmit={onSubmit}>
			<h1>Pick a new password</h1>
			{error && (
				<p role="alert" className="font-bold text-destructive">
					{error}
				</p>
			)}
			<div className="grid gap-1.5">
				<label htmlFor="password">New password</label>
				<Input
					id="password"
					name="password"
					type="password"
					required
					minLength={8}
					maxLength={128}
					autoComplete="new-password"
					aria-describedby="password-hint"
				/>
				<p id="password-hint" className="text-muted-foreground text-sm">
					At least 8 characters.
				</p>
			</div>
			<Button type="submit" disabled={pending}>
				Save it
			</Button>
			<p className="text-muted-foreground text-sm">
				<Link href="/forgot-password" className={quietLink}>
					Send me a new link
				</Link>
			</p>
		</form>
	);
}
