import { challengeDays, type Day, dayIn, daysBetween } from "@nzd/db/rules";
import type { Metadata, ResolvingMetadata } from "next";
import Link from "next/link";
import { Back } from "@/components/back";
import {
	AboutChallenge,
	ChallengeBell,
	JoinForm,
	LeaveChallenge,
	LinkedHabit,
	LogChallenge,
	ManageChallenge,
} from "@/components/challenges";
import { Live } from "@/components/live";
import { LocalDay } from "@/components/local-day";
import { CopyLink } from "@/components/people";
import { NewPost, Posts } from "@/components/posts";
import { buttonVariants } from "@/components/ui/button";
import { areaHex, paint, tint } from "@/lib/colors";
import { describeChallenge, describeWhen, fits, people } from "@/lib/describe";
import { dayAndYear, plural } from "@/lib/format";
import { findMe, getDates, getTimeZone } from "@/lib/me";
import {
	getQueryClient,
	HydrateClient,
	orNotFound,
	trpc,
} from "@/lib/trpc/server";
import type { Challenge } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

const getChallenge = async (id: string) =>
	getQueryClient()
		.fetchQuery(
			trpc.challenges.get.queryOptions({
				id,
				today: dayIn(await getTimeZone()),
			}),
		)
		.catch(orNotFound);

/** Its name is only for link previews. The tab's title stays general. */
export async function generateMetadata(
	{ params }: Props,
	parent: ResolvingMetadata,
): Promise<Metadata> {
	const challenge = await getChallenge((await params).id);
	return {
		title: "Challenge",
		robots: { index: false },
		openGraph: {
			...(await parent).openGraph, // the picture, which would be lost otherwise
			title: challenge.name,
			description: `${describeChallenge(challenge)}. Started by ${challenge.creator}.`,
		},
	};
}

export default async function ChallengePage({ params }: Props) {
	const { id } = await params;
	const [me, tz, dates] = await Promise.all([
		findMe(),
		getTimeZone(),
		getDates(),
	]);
	const today = dayIn(tz);
	const challenge = await getChallenge(id);
	const { name, about, color, creator, isMine, joined, open, members } =
		challenge;
	const over = today > challenge.endsOn;
	const started = today >= challenge.startsOn;
	const canPost = joined && started && !over;
	if (joined && !over)
		await getQueryClient().fetchQuery(trpc.reminders.get.queryOptions());
	const { habits, areas } = me
		? await getQueryClient().fetchQuery(trpc.tracked.queryOptions())
		: { habits: [], areas: [] };
	const habit = habits.find((h) => h.id === challenge.habitId);

	const facts = [
		["How often", describeChallenge(challenge)],
		[
			"Dates",
			dates.range(
				dates.shortDay(challenge.startsOn),
				dayAndYear(challenge.endsOn, today, dates),
			),
		],
		["Started by", isMine ? "You" : creator],
		["Who can join", open ? "Anyone" : "Invited people"],
	];
	/** Only in view for whoever's still deciding. Once you're in, you know what it's about. */
	const details = (
		<div>
			{about && (
				<div className="mb-3">
					<h3 className="text-(--soft)! font-normal! text-base tracking-normal!">
						Goal
					</h3>
					<p className="wrap-anywhere mt-1 font-semibold text-xl leading-snug">
						{about}
					</p>
				</div>
			)}
			<dl>
				{facts.map(([label, value]) => (
					<div
						key={label}
						className="flex justify-between gap-6 border-b py-2.5 last:border-0"
					>
						<dt className="shrink-0 text-(--soft)">{label}</dt>
						<dd className="wrap-anywhere text-right font-semibold">{value}</dd>
					</div>
				))}
			</dl>
			{habit && (
				<LinkedHabit
					id={id}
					habitId={habit.id}
					today={today}
					over={over}
					habits={habits
						.filter((h) => h === habit || fits(h, challenge))
						.map((h) => ({
							id: h.id,
							name: h.name,
							color: areaHex(areas.find((a) => a.id === h.areaId)),
							days: challengeDays(challenge, h, today).length,
						}))}
				/>
			)}
		</div>
	);

	return (
		<>
			<LocalDay today={today} signedIn={!!me} />
			<Live challenge={id} />
			{me && (
				<div className="flex flex-wrap items-end justify-between gap-2">
					<Back href="/app/challenges">
						{/* The buttons need the room on a phone. */}
						<span className="max-sm:sr-only">All challenges</span>
					</Back>
					<div className="flex gap-2">
						{open && !over && <CopyLink path={`/challenges/${id}`} icon />}
						{joined && !over && (
							<HydrateClient>
								<ChallengeBell id={id} muted={challenge.muted} />
							</HydrateClient>
						)}
						{joined && <AboutChallenge>{details}</AboutChallenge>}
					</div>
				</div>
			)}
			<section
				className="tile mt-5 grid items-start gap-x-12 gap-y-5 sm:p-8! md:has-[ol]:grid-cols-2"
				style={tint(paint(color))}
			>
				<div>
					<h1 className="wrap-anywhere">{name}</h1>
					<p className="mt-2 text-lg">
						{describeWhen(challenge, today, dates)}
					</p>
				</div>
				{joined
					? started && (
							<HydrateClient>
								<LogChallenge challenge={challenge} today={today} />
							</HydrateClient>
						)
					: details}
				{!over && !joined && (
					<div>
						{me ? (
							<JoinForm
								id={id}
								name={name}
								today={today}
								habits={habits
									.filter((h) => fits(h, challenge))
									.map(({ id, name }) => ({ id, name }))}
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
			</section>

			<Leaderboard challenge={challenge} today={today} />

			{(canPost || challenge.posts.length > 0) && (
				<Posts posts={challenge.posts} isMine={isMine}>
					{canPost && <NewPost id={id} open={open} today={today} />}
				</Posts>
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

/** Everyone who signed up, the most days first. Equal scores share a place. */
async function Leaderboard({
	challenge,
	today,
}: {
	challenge: Challenge;
	today: Day;
}) {
	const { members, total, startsOn, endsOn, color } = challenge;
	const { shortDay, range } = await getDates();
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
					Each bar covers {range(shortDay(startsOn), shortDay(endsOn))}. It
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
