import { dayIn } from "@nzd/db/rules";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HabitDetails } from "@/components/habit-details";
import { getDays, getTimeZone } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Habit" };

export default async function HabitPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const { today } = await getDays();
	const { habits } = await getQueryClient().fetchQuery(
		trpc.tracked.queryOptions(),
	);
	const habit = habits.find((h) => h.id === id);
	if (!habit) notFound();
	return (
		<HydrateClient>
			<HabitDetails
				id={id}
				created={dayIn(await getTimeZone(), habit.createdAt)}
				today={today}
			/>
		</HydrateClient>
	);
}
