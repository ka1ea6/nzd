import type { Metadata } from "next";
import { Tracker } from "@/components/tracker";
import { getDays } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
	const days = await getDays();
	await getQueryClient().fetchQuery(trpc.tracked.queryOptions());
	return (
		<HydrateClient>
			<Tracker {...days} day={days.today} />
		</HydrateClient>
	);
}
