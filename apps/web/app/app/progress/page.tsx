import { dayIn } from "@nzd/db/rules";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Progress } from "@/components/progress";
import { GRAPHS, pickYear, RANGES } from "@/lib/format";
import { getDates, getDays, getTimeZone } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Your progress" };

export default async function ProgressPage({
	searchParams,
}: {
	searchParams: Promise<{ year?: string }>;
}) {
	const [saved, days, dates, tz] = await Promise.all([
		cookies(),
		getDays(),
		getDates(),
		getTimeZone(),
	]);
	const year = pickYear((await searchParams).year, days.today, dates);
	const { habits } = await getQueryClient().fetchQuery(
		trpc.tracked.queryOptions(),
	);
	return (
		<HydrateClient>
			<Progress
				{...days}
				year={year}
				range={
					RANGES.find((r) => r === saved.get("range")?.value) ?? "3 months"
				}
				graph={GRAPHS.find((g) => g === saved.get("graph")?.value) ?? "bars"}
				created={Object.fromEntries(
					habits.map((h) => [h.id, dayIn(tz, h.createdAt)]),
				)}
			/>
		</HydrateClient>
	);
}
