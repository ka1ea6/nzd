import type { Metadata } from "next";
import { ChallengeList, NewChallenge } from "@/components/challenges";
import { Live } from "@/components/live";
import { LocalDay } from "@/components/local-day";
import { getDays } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Challenges" };

/** The browser keeps it for 5 minutes, to go back to at once. Its queries bring it up to date. */
export const unstable_dynamicStaleTime = 300;

export default async function ChallengesPage() {
	const { today } = await getDays();
	await getQueryClient().fetchQuery(
		trpc.challenges.list.queryOptions({ today }),
	);
	return (
		<>
			<LocalDay today={today} signedIn />
			<Live open />
			<div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6 pt-4 md:pt-8">
				<div>
					<h1>Challenges</h1>
					<p className="mt-3 max-w-[46ch] text-lg text-muted-foreground leading-snug">
						Pick something to do together for a while. Everyone’s ticks go on
						one leaderboard.
					</p>
				</div>
				<NewChallenge today={today} />
			</div>
			<HydrateClient>
				<ChallengeList today={today} />
			</HydrateClient>
		</>
	);
}
