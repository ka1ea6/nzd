import { dayIn } from "@nzd/db/rules";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AreaDetails } from "@/components/area-details";
import { getDays, getTimeZone } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Area" };

/** The browser keeps it for 5 minutes, to go back to at once. Its queries bring it up to date. */
export const unstable_dynamicStaleTime = 300;

/** An area, or "none" for what's outside any. */
export default async function AreaPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const [{ today }, tz] = await Promise.all([getDays(), getTimeZone()]);
	const { areas, habits } = await getQueryClient().fetchQuery(
		trpc.tracked.queryOptions(),
	);
	if (id !== "none" && !areas.some((a) => a.id === id)) notFound();
	return (
		<HydrateClient>
			<AreaDetails
				id={id === "none" ? null : id}
				created={Object.fromEntries(
					habits.map((h) => [h.id, dayIn(tz, h.createdAt)]),
				)}
				today={today}
				timeZone={tz}
			/>
		</HydrateClient>
	);
}
