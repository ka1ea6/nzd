"use client";

import { LinkIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Adds someone by username, and lists whoever's been added. */
export function People({
	label,
	action,
	names,
	pending,
	onAdd,
	onRemove,
}: {
	label: string;
	action: string;
	names: string[];
	pending: boolean;
	onAdd: (username: string, options: { onSuccess: () => void }) => void;
	onRemove: (username: string) => void;
}) {
	const [username, setUsername] = useState("");
	return (
		<div>
			<form
				className="grid gap-1.5"
				onSubmit={(event) => {
					event.preventDefault();
					onAdd(username, { onSuccess: () => setUsername("") });
				}}
			>
				<label htmlFor="person">{label}</label>
				<div className="flex gap-2.5">
					<Input
						id="person"
						value={username}
						onChange={(event) => setUsername(event.target.value)}
						placeholder="Their username"
						required
						maxLength={40}
						autoComplete="off"
						autoCapitalize="none"
						spellCheck={false}
					/>
					<Button type="submit" disabled={pending}>
						{action}
					</Button>
				</div>
			</form>
			{names.length > 0 && (
				<ul className="mt-2">
					{names.map((name) => (
						<li
							key={name}
							className="flex min-h-12 items-center justify-between gap-4 border-b"
						>
							<span className="wrap-anywhere font-semibold">{name}</span>
							<Button
								variant="link"
								aria-label={`Remove ${name}`}
								disabled={pending}
								onClick={() => onRemove(name)}
							>
								Remove
							</Button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

/** Copies the address of a page on this site. */
export function copyLink(path: string) {
	const url = window.location.origin + path;
	// The clipboard is only there on localhost and over HTTPS.
	const copied =
		navigator.clipboard?.writeText(url) ?? Promise.reject(new Error());
	copied.then(
		() => toast("Link copied"),
		() => window.prompt("Copy this link", url),
	);
}

/** A page on this site, ready to send to someone. */
export function CopyLink({ path, icon }: { path: string; icon?: boolean }) {
	return (
		<Button
			variant="outline"
			className={icon ? "size-11 rounded-full px-0" : ""}
			aria-label={icon ? "Copy link" : undefined}
			title={icon ? "Copy link" : undefined}
			onClick={() => copyLink(path)}
		>
			{icon ? <LinkIcon className="size-5" /> : "Copy link"}
		</Button>
	);
}
