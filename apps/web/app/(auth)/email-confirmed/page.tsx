import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Your email" };

/** Where the link that confirms an email ends up. It may open in a browser that isn't logged in. */
export default async function EmailConfirmedPage({
	searchParams,
}: {
	searchParams: Promise<{ error?: string | string[] }>;
}) {
	const { error } = await searchParams;
	return (
		<div className="grid justify-items-start gap-5">
			<h1>{error ? "That link didn’t work" : "Your email is saved"}</h1>
			<p className="text-lg">
				{error
					? "It may be too old, or already used. You can get a new one in Settings."
					: "If you forget your password, that’s where we’ll send a link to pick a new one."}
			</p>
			<Link href="/app/settings" className={buttonVariants()}>
				Go to Settings
			</Link>
		</div>
	);
}
