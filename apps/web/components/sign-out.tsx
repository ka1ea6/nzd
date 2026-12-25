"use client";

import { Button } from "@/components/ui/button";
import { forget } from "@/lib/analytics";
import { authClient } from "@/lib/auth-client";

export function SignOut() {
	return (
		<Button
			variant="link"
			onClick={async () => {
				// This device shouldn't keep getting their reminder.
				const worker = await navigator.serviceWorker?.getRegistration();
				const device = await worker?.pushManager?.getSubscription();
				await device?.unsubscribe();
				await authClient.signOut();
				forget();
				// A full load, so the next person on this device doesn't see cached data.
				window.location.assign("/");
			}}
		>
			Log out
		</Button>
	);
}
