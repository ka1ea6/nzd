import { dayIn } from "@nzd/db/rules";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HabitDetails } from "@/components/habit-details";
import { getDays, getTimeZone } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Habit" };

/** The browser keeps it for 5 minutes, to go back to at once. Its queries bring it up to date. */
export const unstable_dynamicStaleTime = 300;

export default async function HabitPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ challenge?: string }>;
}) {
	const { id } = await params;
	const { challenge: from } = await searchParams;
	const { today } = await getDays();
	const { habits } = await getQueryClient().fetchQuery(
		trpc.tracked.queryOptions(),
	);
	const habit = habits.find((h) => h.id === id);
	if (!habit) notFound();
	const challenge = from
		? await getQueryClient()
				.fetchQuery(trpc.challenges.get.queryOptions({ id: from, today }))
				// Gone, or never one. The way back is to its area then.
				.catch(() => null)
		: null;
	return (
		<HydrateClient>
			<HabitDetails
				id={id}
				created={dayIn(await getTimeZone(), habit.createdAt)}
				today={today}
				challenge={challenge && { id: challenge.id, name: challenge.name }}
			/>
		</HydrateClient>
	);
}
