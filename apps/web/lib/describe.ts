import {
	countIn,
	type Day,
	daysBetween,
	due,
	type habitRecord,
	habitStreak,
	isPaused,
	type Schedule,
} from "@nzd/db/rules";
import type { Mark } from "@/components/calendar";
import { longDay, plural, shortDay, weekday } from "./format";
import type { Challenge, Habit } from "./types";

type Asked = Omit<Schedule, "since">;

export const times = (n: number) => (n === 1 ? "once" : `${n} times`);

/** Counted up through the day, like 8 glasses of water, rather than ticked. */
export const isCounted = ({ kind, period, target }: Asked) =>
	kind === "keep" && period === "day" && target > 1;

/** "3 times a week" */
export function describeSchedule({ kind, target, period }: Asked) {
	if (kind === "keep")
		return period === "day" && target === 1
			? "every day"
			: `${times(target)} a ${period}`;
	return target === 0 ? "not at all" : `at most ${times(target)} a ${period}`;
}

/** "Paused until 2 January" */
export function describePause({ pauses }: Habit, day: Day) {
	if (!isPaused(pauses, day)) return null;
	const until = pauses
		.filter((p) => isPaused([p], day))
		.map((p) => p.until)
		.sort()
		.at(-1);
	return until ? `Paused until ${shortDay(until)}` : "Paused";
}

/** "2 of 3 this week, 4 weeks in a row" */
export function describeProgress(habit: Habit, day: Day, isToday: boolean) {
	const { kind, target, period, entries } = habit;
	const streak = habitStreak(habit, day);
	const run = `${plural(streak, period)} in a row`;
	const when =
		period === "day"
			? isToday
				? "today"
				: "that day"
			: `${isToday ? "this" : "that"} ${period}`;
	if (kind === "stop" && target === 0) {
		const slips = entries[day];
		if (slips) return `Slipped ${times(slips)} ${when}`;
		return streak > 0 ? `${plural(streak, "day")} clean` : "Day one";
	}
	const n = countIn(habit, day);
	if (kind === "stop") {
		if (n > target) return `${n} ${when}, over your limit of ${target}`;
		return `${n} of ${target} allowed ${when}${streak > 0 ? `, within limit for ${plural(streak, period)}` : ""}`;
	}
	// One day in a row is just a tick.
	if (period === "day" && target === 1) return streak > 1 ? run : null;
	const progress =
		n > target ? `${n} ${when}, goal ${target}` : `${n} of ${target} ${when}`;
	return `${progress}${streak > 0 ? `, ${run}` : ""}`;
}

/** What it takes to hit this week's, month's or year's target from here. */
export function describeDue(habit: Habit, today: Day) {
	const left = due(habit, today);
	if (!left) return null;
	const { needed, by, spare } = left;
	if (spare < 0)
		return {
			text: `Too late for ${habit.target} this ${habit.period}`,
			urgent: false,
		};
	const urgent = spare <= 1;
	// Months and years are long, so only speak up when they're running out.
	if (habit.period !== "week" && !urgent) return null;
	if (by === today) return { text: "Do it today to make it", urgent };
	const end = habit.period === "week" ? weekday(by) : shortDay(by);
	return {
		text: `${needed} more by ${end}${spare === 0 ? ", no days to spare" : ""}`,
		urgent,
	};
}

export const capital = (text: string) =>
	text.charAt(0).toUpperCase() + text.slice(1);

/** "4 weeks in a row" */
export function describeStreak(habit: Habit, today: Day) {
	const { kind, target, period } = habit;
	const streak = habitStreak(habit, today);
	if (kind === "keep")
		return streak > 0
			? `${plural(streak, period)} in a row`
			: "No run right now";
	if (target === 0)
		return streak > 0 ? `${plural(streak, "day")} clean` : "Day one";
	if (countIn(habit, today) > target) return "Over the limit";
	return streak > 0
		? `Within the limit for ${plural(streak, period)}`
		: "Within the limit so far";
}

/** "Longest run: 4 weeks. Hit in 9 of 12 weeks." */
export function describeRecord(
	{ kind, target, period }: Habit,
	{ longest, hits, total }: ReturnType<typeof habitRecord>,
) {
	if (total === 0) return "Nothing to count yet.";
	const best = `Longest run: ${plural(longest, period)}.`;
	const out = `${hits} of ${plural(total, period)}`;
	if (kind === "keep") return `${best} Hit in ${out}.`;
	return target === 0
		? `${best} Clean on ${out}.`
		: `${best} Within the limit in ${out}.`;
}

/** The first day a habit has anything to say about. */
export const habitStart = ({ since, entries }: Habit, created: Day) =>
	[created, since ?? created, ...Object.keys(entries)].sort()[0] ?? created;

/** How each day of a habit looks on a calendar. */
export const habitMark =
	({ kind, target, period, entries, pauses }: Habit, hex: string, today: Day) =>
	(d: Day): Mark => {
		const n = entries[d] ?? 0;
		if (kind === "stop")
			return n > 0
				? { slips: n, label: times(n) }
				: { fill: hex, label: "clean" };
		if (n > 0)
			return period === "day" && n < target
				? // Fills up from the bottom.
					{
						fill: `linear-gradient(to top, ${hex} ${(n / target) * 100}%, #eceef5 0)`,
						label: `${n} of ${target}`,
					}
				: { fill: hex, label: "done" };
		if (isPaused(pauses, d)) return { label: "paused" };
		// Only a daily habit is missed on any one day.
		return period === "day"
			? { missed: d < today, label: d === today ? "nothing yet" : "missed" }
			: { label: "not that day" };
	};

export const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);

type Dates = Pick<Challenge, "startsOn" | "endsOn">;
const lasts = ({ startsOn, endsOn }: Dates) =>
	daysBetween(startsOn, endsOn) + 1;

/** "3 days a week for 30 days" */
export const describeChallenge = (c: Asked & Dates) =>
	`${
		c.period === "week"
			? `${plural(c.target, "day")} a week`
			: capital(describeSchedule(c))
	} for ${plural(lasts(c), "day")}`;

/** "Day 4 of 30, ends 22 January" */
export function describeWhen(c: Dates, today: Day) {
	if (today < c.startsOn) return `Starts ${longDay(c.startsOn)}`;
	if (today > c.endsOn) return `Ended ${shortDay(c.endsOn)}`;
	const day = daysBetween(c.startsOn, today) + 1;
	return `Day ${day} of ${lasts(c)}, ${today === c.endsOn ? "the last one" : `ends ${shortDay(c.endsOn)}`}`;
}
