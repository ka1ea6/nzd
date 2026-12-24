import { FIRST_DAY, isDay } from "@nzd/db/rules";
import { notFound, redirect } from "next/navigation";
import { Tracker } from "@/components/tracker";
import { longDay } from "@/lib/format";
import { getDays } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

type Props = { params: Promise<{ day: string }> };

export async function generateMetadata({ params }: Props) {
	const { day } = await params;
	return { title: isDay(day) ? longDay(day) : "Not found" };
}

export default async function DayPage({ params }: Props) {
	const { day } = await params;
	const days = await getDays();
	if (!isDay(day) || day < FIRST_DAY || day > days.today) notFound();
	if (day === days.today) redirect("/app");
	await getQueryClient().fetchQuery(trpc.tracked.queryOptions());
	return (
		<HydrateClient>
			<Tracker {...days} day={day} />
		</HydrateClient>
	);
}
