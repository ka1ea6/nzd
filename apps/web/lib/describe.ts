import {
	addDays,
	countBetween,
	countIn,
	type Day,
	daysBetween,
	doneByDay,
	due,
	type habitRecord,
	habitStreak,
	isPaused,
	periodStart,
	type Schedule,
	stepsByDay,
	weakWeekday,
} from "@nzd/db/rules";
import type { Mark } from "@/components/calendar";
import { bands, dayColors } from "./colors";
import { type Dates, plural, signed } from "./format";
import type { Challenge, Habit, Tracked } from "./types";

type Asked = Omit<Schedule, "since">;

export const times = (n: number) => (n === 1 ? "once" : `${n} times`);

/** Counted up through the day, like 8 glasses of water, rather than ticked. */
export const isCounted = ({ kind, period, target }: Asked) =>
	kind === "keep" && period === "day" && target > 1;

/** Whether a habit can be ticked for a challenge that asks this. */
export const fits = (habit: Habit, asked: Asked) =>
	!habit.archived &&
	habit.kind === asked.kind &&
	(!isCounted(asked) || isCounted(habit));

/** "3 times a week" */
export function describeSchedule({ kind, target, period }: Asked) {
	if (kind === "keep")
		return period === "day" && target === 1
			? "every day"
			: `${times(target)} a ${period}`;
	return target === 0 ? "not at all" : `at most ${times(target)} a ${period}`;
}

/** "Paused until 2 January" */
export function describePause({ pauses }: Habit, day: Day, dates: Dates) {
	if (!isPaused(pauses, day)) return null;
	const until = pauses
		.filter((p) => isPaused([p], day))
		.map((p) => p.until)
		.sort()
		.at(-1);
	return until ? `Paused until ${dates.shortDay(until)}` : "Paused";
}

/** "2 of 3 this week" until it's hit, then "4 weeks in a row". */
export function describeProgress(habit: Habit, day: Day, isToday: boolean) {
	const { kind, target, period, entries } = habit;
	const streak = habitStreak(habit, day);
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
	if (kind === "stop")
		return n > target
			? `${n} ${when}, over your limit of ${target}`
			: `${n} of ${target} allowed ${when}`;
	// One in a row is just a tick.
	const isTick = period === "day" && target === 1;
	if (streak > 1 && (isTick || n >= target))
		return `${plural(streak, period)} in a row`;
	return isTick ? null : `${n} of ${target} ${when}`;
}

/** What it takes to hit this week's, month's or year's target from here. */
export function describeDue(habit: Habit, today: Day, dates: Dates) {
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
	const end = habit.period === "week" ? dates.weekday(by) : dates.shortDay(by);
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

const LENGTH = { day: 1, week: 7, month: 30.4, year: 365 };

/** Why a habit falls short, looking back to `from`. Nothing if it's going fine. */
export function describeWhy(
	habit: Habit,
	{ hits, total }: { hits: number; total: number },
	from: Day,
	today: Day,
	dates: Dates,
) {
	const { kind, target, period, entries } = habit;
	if (hits === total) return null;
	if (kind === "stop" && target === 0) {
		const last = Object.keys(entries).sort().at(-1);
		return last ? `Last slip on ${dates.shortDay(last)}` : null;
	}
	if (period === "day" && target === 1) {
		const weak = weakWeekday(habit, from, addDays(today, -1));
		return weak === null
			? null
			: `Missed most on ${dates.weekday(addDays(periodStart(today, "week"), weak))}`;
	}
	const periods = (daysBetween(from, today) + 1) / LENGTH[period];
	// A week says nothing about a month.
	if (periods < 0.9) return null;
	const average = countBetween(entries, from, today) / periods;
	return `About ${Number(average.toFixed(1))} a ${period}, ${kind === "keep" ? "the target is" : "the limit is"} ${target}`;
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

type Span = Pick<Challenge, "startsOn" | "endsOn">;
const lasts = ({ startsOn, endsOn }: Span) => daysBetween(startsOn, endsOn) + 1;

/** "3 days a week for 30 days" */
export const describeChallenge = (c: Asked & Span) =>
	`${
		c.period === "week"
			? `${plural(c.target, "day")} a week`
			: capital(describeSchedule(c))
	} for ${plural(lasts(c), "day")}`;

/** "Day 4 of 30, ends 22 January" */
export function describeWhen(c: Span, today: Day, dates: Dates) {
	if (today < c.startsOn) return `Starts ${dates.longDay(c.startsOn)}`;
	if (today > c.endsOn) return `Ended ${dates.shortDay(c.endsOn)}`;
	const day = daysBetween(c.startsOn, today) + 1;
	return `Day ${day} of ${lasts(c)}, ${today === c.endsOn ? "the last one" : `ends ${dates.shortDay(c.endsOn)}`}`;
}

/** For the calendars: what was done each day, in your areas' colours, and the days that were zeros. */
export function dayCalendar(data: Tracked, joined: Day, today: Day) {
	const done = doneByDay(data);
	const colors = dayColors(data);
	const steps = stepsByDay(data);
	return {
		today,
		// Days before you joined aren't zeros, unless you filled in something earlier.
		start: [joined, ...Object.keys(done)].reduce((a, b) => (a < b ? a : b)),
		mark: (d: Day): Mark => {
			const n = done[d] ?? 0;
			const { forward = 0, back = 0 } = steps[d] ?? {};
			const score = forward - back;
			if (n > 0)
				return {
					score,
					fill: bands(colors[d] ?? []),
					colors: colors[d],
					label: `${n} done, counter at ${signed(score)}`,
				};
			return d === today
				? { score, label: "nothing yet" }
				: { score, missed: true, label: "zero day" };
		},
	};
}
