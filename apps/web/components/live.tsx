"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { io } from "socket.io-client";
import { API_URL } from "@/lib/env";

/**
 * Loads the page again when someone changes what's on it: one challenge, one share, or else what's
 * yours, plus what's open to everyone. Connected only while it's in view, and it catches up on
 * coming back. Socket.IO falls back to plain HTTP where WebSockets don't get through.
 * ponytail: misses a change made between the page loading and this connecting, until the next one.
 */
export function Live({
	challenge,
	share,
	open,
}: {
	challenge?: string;
	share?: string;
	open?: boolean;
}) {
	const router = useRouter();
	const queryClient = useQueryClient();
	useEffect(() => {
		let due: ReturnType<typeof setTimeout> | undefined;
		let last = 0;
		let dropped = false;

		/** Many at once count as one, and it's at most every 2 seconds. */
		const reload = () => {
			due ??= setTimeout(
				() => {
					due = undefined;
					// What comes back could briefly undo a tick that's still being saved.
					if (queryClient.isMutating()) return reload();
					last = Date.now();
					router.refresh();
				},
				Math.max(200, last + 2000 - Date.now()),
			);
		};
		const drop = () => {
			dropped = true;
		};
		const socket = io(API_URL, {
			path: "/trpc/live",
			auth: { challenge, share, open },
			withCredentials: true,
			autoConnect: false,
			forceNew: true,
		});
		socket.on("changed", reload);
		socket.on("disconnect", drop);
		socket.on("connect_error", drop);
		socket.on("connect", () => {
			if (dropped) reload();
		});
		const onVisibility = () => {
			if (document.hidden) {
				socket.disconnect();
				return;
			}
			reload();
			socket.connect();
		};
		if (!document.hidden) socket.connect();
		document.addEventListener("visibilitychange", onVisibility);
		return () => {
			document.removeEventListener("visibilitychange", onVisibility);
			clearTimeout(due);
			socket.off();
			socket.disconnect();
		};
	}, [challenge, share, open, router, queryClient]);
	return null;
}
