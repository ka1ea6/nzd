import type { Metadata } from "next";
import { Live } from "@/components/live";
import { Tracker } from "@/components/tracker";
import { getDays } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Today" };

/** The browser keeps it for 5 minutes, to go back to at once. Its queries bring it up to date. */
export const unstable_dynamicStaleTime = 300;

export default async function TodayPage() {
	const days = await getDays();
	const client = getQueryClient();
	await Promise.all([
		client.fetchQuery(trpc.tracked.queryOptions()),
		client.fetchQuery(trpc.challenges.list.queryOptions({ today: days.today })),
	]);
	return (
		<HydrateClient>
			<Live />
			<Tracker {...days} day={days.today} />
		</HydrateClient>
	);
}
