import {
	areaStreak,
	countBetween,
	type Day,
	dayIn,
	doneByDay,
	habitRecord,
} from "@nzd/db/rules";
import type { Metadata, ResolvingMetadata } from "next";
import Link from "next/link";
import { Year } from "@/components/calendar";
import { Live } from "@/components/live";
import { LocalDay } from "@/components/local-day";
import { OneOffs } from "@/components/one-offs";
import { LeaveShare } from "@/components/share";
import { buttonVariants } from "@/components/ui/button";
import { areaHex, bands, dayColors, tint } from "@/lib/colors";
import {
	capital,
	describeProgress,
	describeRecord,
	describeSchedule,
	describeStreak,
	habitMark,
	habitStart,
	isCounted,
} from "@/lib/describe";
import { pickYear, plural } from "@/lib/format";
import { findMe, getDates, getTimeZone } from "@/lib/me";
import { getQueryClient, orNotFound, trpc } from "@/lib/trpc/server";
import type { Habit } from "@/lib/types";

type Props = {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ year?: string }>;
};

const getShare = (id: string) =>
	getQueryClient()
		.fetchQuery(trpc.shares.view.queryOptions({ id }))
		.catch(orNotFound);

/** Its name is only for link previews. The tab's title stays general. */
export async function generateMetadata(
	{ params }: Props,
	parent: ResolvingMetadata,
): Promise<Metadata> {
	const { data, isArea, owner } = await getShare((await params).id);
	return {
		title: "Shared progress",
		robots: { index: false },
		openGraph: {
			...(await parent).openGraph, // the picture, which would be lost otherwise
			title: (isArea ? data.areas : data.habits)[0]?.name,
			description: `See how it’s going for ${owner}.`,
		},
	};
}

/** Someone's area or habit, to look at. The id is a public link's secret, or the share's own id. */
export default async function SharedPage({ params, searchParams }: Props) {
	const { id } = await params;
	const share = await getShare(id);
	const [me, tz, dates] = await Promise.all([
		findMe(),
		getTimeZone(),
		getDates(),
	]);
	const today = dayIn(tz);
	const { data } = share;
	const hex = areaHex(share.color ? { color: share.color } : undefined);
	const year = pickYear((await searchParams).year, today, dates);

	const habit = share.isArea ? undefined : data.habits[0];
	const area = data.areas[0];
	const created = habit ? dayIn(tz, habit.createdAt) : today;
	const done = doneByDay(data);
	const colors = dayColors(data);
	const start = habit
		? habitStart(habit, created)
		: (Object.keys(done).sort()[0] ?? today);
	const streak = area ? areaStreak(data, area.id, today) : 0;
	const wins = data.wins.filter((w) => dates.year(w.day) === year);

	return (
		<>
			<LocalDay today={today} signedIn={!!me} />
			<Live share={id} />
			<section className="tile sm:p-8!" style={tint(hex)}>
				<p className="text-lg">
					{share.isMine ? "This is what others see" : `From ${share.owner}`}
				</p>
				<h1 className="wrap-anywhere mt-2">{habit?.name ?? area?.name}</h1>
				{habit ? (
					<>
						<p className="mt-2 text-lg">
							{capital(describeSchedule(habit))}
							{habit.archived && ", archived"}
						</p>
						<h2 className="mt-9 text-3xl!">{describeStreak(habit, today)}</h2>
						<p className="mt-2 text-lg">
							{describeRecord(habit, habitRecord(habit, created, today))}
						</p>
					</>
				) : (
					<>
						<h2 className="mt-9 text-3xl!">
							{streak > 0
								? `${plural(streak, "day")} in a row`
								: "No run right now"}
						</h2>
						<p className="mt-2 text-lg">
							{plural(Object.keys(done).length, "day")} with something done so
							far.
						</p>
						<ul className="chips mt-6">
							{data.habits
								.filter((h) => !h.archived)
								.map((h) => (
									<HabitCard key={h.id} habit={h} today={today} />
								))}
						</ul>
					</>
				)}
			</section>

			<section className="mt-12" aria-label="History">
				<div className="mb-6 flex items-center gap-4">
					<h2 className="text-2xl">{year}</h2>
					{start < dates.yearStart(year) && (
						<Link
							href={`?year=${year - 1}`}
							className={buttonVariants({ variant: "outline", size: "sm" })}
						>
							See {year - 1}
						</Link>
					)}
					{year < dates.year(today) && (
						<Link
							href={`?year=${year + 1}`}
							className={buttonVariants({ variant: "outline", size: "sm" })}
						>
							See {year + 1}
						</Link>
					)}
				</div>
				<Year
					dates={dates}
					readOnly
					year={year}
					today={today}
					start={start}
					mark={
						habit
							? habitMark(habit, hex, today)
							: (d) =>
									done[d]
										? { fill: bands(colors[d] ?? []), label: `${done[d]} done` }
										: { label: "nothing" }
					}
					total={habit && ((from, to) => countBetween(habit.entries, from, to))}
				/>
				{habit && (
					<p className="mt-6 text-muted-foreground text-sm">
						{habit.kind === "stop"
							? "A dark square is a slip. The rest are clean."
							: isCounted(habit)
								? "A full square is a day it was hit. A partly filled one got part of the way."
								: "A filled square is a day it was done."}{" "}
						The number is the month’s total.
					</p>
				)}
			</section>

			<OneOffs
				title={`Written down in ${year}`}
				dates={dates}
				wins={wins}
				areas={data.areas}
			/>
			{share.id && (
				<p className="mt-12">
					<LeaveShare id={share.id} />
				</p>
			)}
		</>
	);
}

/** How a habit in a shared area is going today. */
function HabitCard({ habit, today }: { habit: Habit; today: Day }) {
	const done =
		habit.kind === "keep" &&
		(habit.entries[today] ?? 0) >= (isCounted(habit) ? habit.target : 1);
	return (
		<li className="chip" data-done={done ? "" : undefined}>
			<div className="min-w-0 px-3 py-2.5">
				<span className="wrap-anywhere block font-semibold">{habit.name}</span>
				<span className="mt-1 block text-muted-foreground text-sm">
					{describeProgress(habit, today, true) ??
						capital(describeSchedule(habit))}
				</span>
			</div>
		</li>
	);
}
