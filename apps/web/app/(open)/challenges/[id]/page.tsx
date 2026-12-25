import { type Day, dayIn, daysBetween } from "@nzd/db/rules";
import type { Metadata } from "next";
import Link from "next/link";
import { Back } from "@/components/back";
import {
	JoinForm,
	LeaveChallenge,
	LogChallenge,
	ManageChallenge,
} from "@/components/challenges";
import { LocalDay } from "@/components/local-day";
import { CopyLink } from "@/components/people";
import { Posts } from "@/components/posts";
import { buttonVariants } from "@/components/ui/button";
import { paint, tint } from "@/lib/colors";
import {
	describeChallenge,
	describeWhen,
	isCounted,
	people,
} from "@/lib/describe";
import { plural } from "@/lib/format";
import { findMe, getDates, getTimeZone } from "@/lib/me";
import {
	getQueryClient,
	HydrateClient,
	orNotFound,
	trpc,
} from "@/lib/trpc/server";
import type { Challenge } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
	title: "Challenge",
	robots: { index: false },
};

export default async function ChallengePage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const [me, tz, dates] = await Promise.all([
		findMe(),
		getTimeZone(),
		getDates(),
	]);
	const today = dayIn(tz);
	const challenge = await getQueryClient()
		.fetchQuery(trpc.challenges.get.queryOptions({ id, today }))
		.catch(orNotFound);
	const { name, about, color, creator, isMine, joined, open, members } =
		challenge;
	const over = today > challenge.endsOn;
	const canLog = !over && today >= challenge.startsOn;
	if (joined && canLog)
		await getQueryClient().fetchQuery(trpc.tracked.queryOptions());

	return (
		<>
			<LocalDay today={today} signedIn={!!me} />
			{me && <Back href="/app/challenges">All challenges</Back>}
			<section className="tile mt-5 sm:p-8!" style={tint(paint(color))}>
				<h1 className="wrap-anywhere">{name}</h1>
				<p className="mt-2 text-lg">
					{describeChallenge(challenge)}.{" "}
					{describeWhen(challenge, today, dates)}.
				</p>
				{about && <p className="wrap-anywhere mt-4 text-lg">{about}</p>}
				<p className="mt-4">
					Started by {isMine ? "you" : creator}.{" "}
					{open
						? `Anyone can ${over ? "see it" : "join"}.`
						: "Only invited people can see it."}
				</p>
				{canLog && challenge.habitId && (
					<HydrateClient>
						<LogChallenge
							id={id}
							open={open}
							habitId={challenge.habitId}
							name={name}
							today={today}
						/>
					</HydrateClient>
				)}
				{!over && !joined && (
					<div className="mt-7">
						{me ? (
							<JoinForm
								id={id}
								name={name}
								today={today}
								habits={await fitting(challenge)}
							/>
						) : (
							<Link href="/sign-up" className={buttonVariants()}>
								Sign up to join
							</Link>
						)}
						<p className="mt-3 text-sm">
							{open ? "Anyone" : "Everyone in it"} will see your username and
							which days you did it.
						</p>
					</div>
				)}
				{open && !over && (
					<div className="mt-5">
						<CopyLink path={`/challenges/${id}`} />
					</div>
				)}
			</section>

			<Leaderboard challenge={challenge} today={today} />

			{challenge.posts.length > 0 && (
				<Posts posts={challenge.posts} isMine={isMine} />
			)}

			{isMine && (
				<ManageChallenge
					id={id}
					over={over}
					invited={challenge.invited}
					members={members.filter((m) => !m.isMe).map((m) => m.username)}
				/>
			)}
			{joined && (
				<p className="mt-8">
					<LeaveChallenge id={id} />
				</p>
			)}
		</>
	);
}

/** The visitor's own habits that could be ticked for it. */
async function fitting({ kind, target, period }: Challenge) {
	const { habits } = await getQueryClient().fetchQuery(
		trpc.tracked.queryOptions(),
	);
	return habits
		.filter(
			(h) =>
				!h.archived &&
				h.kind === kind &&
				(!isCounted({ kind, target, period }) || isCounted(h)),
		)
		.map(({ id, name }) => ({ id, name }));
}

/** Everyone who signed up, the most days first. Equal scores share a place. */
async function Leaderboard({
	challenge,
	today,
}: {
	challenge: Challenge;
	today: Day;
}) {
	const { members, total, startsOn, endsOn, color } = challenge;
	const { shortDay } = await getDates();
	const length = daysBetween(startsOn, endsOn) + 1;
	const gone = Math.min(length, Math.max(0, daysBetween(startsOn, today) + 1));
	const top = members[0]?.days.length ?? 0;
	const winners = members.filter((m) => m.days.length === top);
	const title =
		today > endsOn && top > 0
			? winners.length > 3
				? `${winners.length} people tied for first`
				: `${winners.map((m) => (m.isMe ? "You" : m.username)).join(" and ")} won`
			: today < startsOn
				? "Who’s in"
				: "Leaderboard";

	return (
		<section
			aria-label="Leaderboard"
			className="tile ink mt-3 p-5! sm:p-8! md:mt-4"
		>
			<h2 className="wrap-anywhere text-3xl!">{title}</h2>
			<p className="mt-2 text-muted-foreground">
				{members.length
					? `${people(members.length)}. The most days wins, out of ${total}.`
					: "Nobody has joined yet."}
			</p>
			<ol className="mt-6 grid gap-2 empty:hidden">
				{members.map(({ username, isMe, days }) => (
					<li
						key={username}
						className={cn(
							"grid grid-cols-[2rem_1fr_auto] items-center gap-x-3 gap-y-2.5 rounded-lg bg-muted px-4 py-3.5 sm:grid-cols-[2rem_11rem_1fr_7rem]",
							isMe && "ring-2 ring-white",
						)}
					>
						<span className="font-bold text-2xl">
							{today < startsOn
								? ""
								: members.findIndex((m) => m.days.length === days.length) + 1}
						</span>
						<span className="wrap-anywhere font-semibold leading-tight">
							{username}
							{isMe && " (you)"}
						</span>
						<Strip
							days={days.map((d) => daysBetween(startsOn, d))}
							length={length}
							gone={gone}
							color={paint(color)}
							label={`${plural(days.length, "day")} of ${total}`}
						/>
						<span className="text-right max-sm:col-start-3 max-sm:row-start-1">
							<b className="text-xl">{days.length}</b>
							<span className="text-muted-foreground"> of {total}</span>
						</span>
					</li>
				))}
			</ol>
			{today <= endsOn && members.length > 0 && gone > 0 && (
				<p className="mt-5 text-muted-foreground text-sm">
					Each bar runs from {shortDay(startsOn)} to {shortDay(endsOn)}. It
					counts what people log themselves
					{challenge.kind === "stop" &&
						", and a clean day counts once it’s over"}
					.
				</p>
			)}
		</section>
	);
}

/** The whole challenge as one bar with a stripe for each day that counted. */
function Strip({
	days,
	length,
	gone,
	color,
	label,
}: {
	days: number[];
	length: number;
	gone: number;
	color: string;
	label: string;
}) {
	return (
		<svg
			role="img"
			aria-label={label}
			viewBox={`0 0 ${length} 1`}
			preserveAspectRatio="none"
			className="h-6 w-full rounded-md max-sm:col-span-full"
		>
			<rect width={length} height={1} fill="rgb(255 255 255 / 0.08)" />
			<rect width={gone} height={1} fill="rgb(255 255 255 / 0.14)" />
			<path
				style={{ fill: color }}
				d={days
					.map((d) => `M${d} 0h${length > 60 ? 1 : 0.88}v1H${d}z`)
					.join("")}
			/>
		</svg>
	);
}
