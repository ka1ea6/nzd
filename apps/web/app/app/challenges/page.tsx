import type { Day } from "@nzd/db/rules";
import type { Metadata } from "next";
import Link from "next/link";
import { NewChallenge } from "@/components/challenges";
import { Live } from "@/components/live";
import { LocalDay } from "@/components/local-day";
import { paint } from "@/lib/colors";
import { describeChallenge, describeWhen, people } from "@/lib/describe";
import { getDates, getDays } from "@/lib/me";
import { getQueryClient, trpc } from "@/lib/trpc/server";
import type { Challenges } from "@/lib/types";

export const metadata: Metadata = { title: "Challenges" };

export default async function ChallengesPage() {
	const { today } = await getDays();
	const all = await getQueryClient().fetchQuery(
		trpc.challenges.list.queryOptions({ today }),
	);
	const live = all.filter((c) => c.endsOn >= today);
	const yours = live.filter((c) => c.joined || c.isMine);
	const invited = live.filter((c) => c.invited && !yours.includes(c));
	const groups: [string, Challenges][] = [
		["You’re invited", invited],
		["Yours", yours],
		[
			"Open to everyone",
			live.filter((c) => !yours.includes(c) && !invited.includes(c)),
		],
		["Finished", all.filter((c) => c.endsOn < today)],
	];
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
			{groups.map(
				([title, some]) =>
					some.length > 0 && (
						<section key={title} className="mt-10">
							<h2 className="mb-4">{title}</h2>
							<ul className="grid gap-3 sm:grid-cols-2 md:gap-4">
								{some.map((c) => (
									<Card key={c.id} challenge={c} today={today} />
								))}
							</ul>
						</section>
					),
			)}
			{!all.length && (
				<p className="mt-10 text-lg">
					None yet. Start the first one, then invite people by username or open
					it to everyone.
				</p>
			)}
		</>
	);
}

async function Card({
	challenge: c,
	today,
}: {
	challenge: Challenges[number];
	today: Day;
}) {
	const dates = await getDates();
	return (
		<li>
			<Link
				href={`/challenges/${c.id}`}
				className="tile block h-full no-underline"
				style={{ background: paint(c.color) }}
			>
				<h3 className="wrap-anywhere text-2xl">{c.name}</h3>
				<p className="mt-2">{describeChallenge(c)}</p>
				<p className="mt-6 text-sm">
					<span className="font-semibold">{describeWhen(c, today, dates)}</span>
					<br />
					{people(c.people)} in, started by {c.isMine ? "you" : c.creator}
				</p>
			</Link>
		</li>
	);
}
