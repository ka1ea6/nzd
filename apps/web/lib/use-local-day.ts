import { type Day, dayIn } from "@nzd/db/rules";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useTRPC } from "./trpc/client";

/**
 * Tells the server the device's timezone, moves the evening reminder to it, and reloads the page's data when the server's idea of
 * today is out of date: on the first visit, after midnight, or after travelling.
 */
export function useLocalDay(today: Day, signedIn = true) {
	const router = useRouter();
	const trpc = useTRPC();
	const { mutate: moveReminder } = useMutation(
		trpc.reminders.moveTo.mutationOptions(),
	);
	useEffect(() => {
		const sync = () => {
			if (document.hidden) return;
			const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
			if (signedIn && !document.cookie.split("; ").includes(`tz=${timeZone}`))
				moveReminder({ timeZone });
			// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API isn't in every browser.
			document.cookie = `tz=${timeZone};path=/;max-age=31536000;samesite=lax`;
			if (dayIn(undefined) !== today) router.refresh();
		};
		sync();
		document.addEventListener("visibilitychange", sync);
		return () => document.removeEventListener("visibilitychange", sync);
	}, [today, signedIn, router, moveReminder]);
}
