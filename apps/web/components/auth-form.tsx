"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics";
import { authClient } from "@/lib/auth-client";

/** What to say when a call to log in, sign up or reset fails. */
export function describeError(error: {
	status: number;
	code?: string;
	message?: string;
}) {
	if (error.status === 429)
		return "Too many tries. Wait a while and try again.";
	if (error.code === "INVALID_TOKEN")
		return "That link is too old, or already used. Get a new one below.";
	if (error.code === "RESET_PASSWORD_DISABLED")
		return "This site can’t send emails yet, so there’s no way to reset it.";
	return error.message ?? "Can’t reach the server. Try again.";
}

/** A quiet link under a form. */
export const quietLink = "font-semibold text-foreground";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
	const router = useRouter();
	const [error, setError] = useState<string>();
	const [pending, setPending] = useState(false);
	const isNew = mode === "sign-up";
	const title = isNew ? "Sign up" : "Log in";

	async function submit(form: FormData) {
		setPending(true);
		setError(undefined);
		const username = String(form.get("username")).trim();
		const password = String(form.get("password"));
		const result = isNew
			? // The API replaces the email with a placeholder: accounts only have a username.
				await authClient.signUp.email({
					username,
					password,
					name: username,
					email: "",
				})
			: await authClient.signIn.username({ username, password });
		if (result.error) {
			setError(describeError(result.error));
			setPending(false);
			return;
		}
		track(isNew ? "signed up" : "logged in");
		router.replace("/app");
		router.refresh();
	}

	return (
		// POST, so a submit before the page's script loads never puts the password in the URL.
		<form
			method="post"
			className="grid gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				submit(new FormData(event.currentTarget));
			}}
		>
			<h1>{title}</h1>
			{error && (
				<p role="alert" className="font-bold text-destructive">
					{error}
				</p>
			)}
			<div className="grid gap-1.5">
				<label htmlFor="username">Username</label>
				<Input
					id="username"
					name="username"
					required
					minLength={3}
					maxLength={30}
					pattern="[A-Za-z0-9_.]+"
					title="Letters, numbers, dots and underscores"
					autoComplete="username"
					autoCapitalize="none"
					spellCheck={false}
				/>
			</div>
			<div className="grid gap-1.5">
				<label htmlFor="password">Password</label>
				<Input
					id="password"
					name="password"
					type="password"
					required
					minLength={isNew ? 8 : undefined}
					maxLength={128}
					autoComplete={isNew ? "new-password" : "current-password"}
					aria-describedby={isNew ? "password-hint" : undefined}
				/>
				{isNew && (
					<p id="password-hint" className="text-muted-foreground text-sm">
						At least 8 characters. Add an email in Settings later, in case you
						forget it.
					</p>
				)}
			</div>
			<Button type="submit" disabled={pending}>
				{title}
			</Button>
			<p className="text-muted-foreground text-sm">
				{!isNew && (
					<>
						<Link href="/forgot-password" className={quietLink}>
							Forgot your password?
						</Link>
						<br />
					</>
				)}
				{isNew ? "Already tracking? " : "New here? "}
				<Link href={isNew ? "/sign-in" : "/sign-up"} className={quietLink}>
					{isNew ? "Log in" : "Sign up"}
				</Link>
			</p>
		</form>
	);
}
