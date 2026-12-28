import { FIRST_DAY, isDay } from "@nzd/db/rules";
import { notFound, redirect } from "next/navigation";
import { DayToCome } from "@/components/plans";
import { Tracker } from "@/components/tracker";
import { getDates, getDays } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

/** The browser keeps it for 5 minutes, to go back to at once. Its queries bring it up to date. */
export const unstable_dynamicStaleTime = 300;

type Props = { params: Promise<{ day: string }> };

export async function generateMetadata({ params }: Props) {
	const { day } = await params;
	return { title: isDay(day) ? (await getDates()).longDay(day) : "Not found" };
}

export default async function DayPage({ params }: Props) {
	const { day } = await params;
	const days = await getDays();
	if (!isDay(day) || day < FIRST_DAY || day >= "2100-01-01") notFound();
	if (day === days.today) redirect("/app");
	await getQueryClient().fetchQuery(trpc.tracked.queryOptions());
	return (
		<HydrateClient>
			{day > days.today ? (
				<DayToCome {...days} day={day} />
			) : (
				<Tracker {...days} day={day} />
			)}
		</HydrateClient>
	);
}
