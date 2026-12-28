// Pure day and streak rules shared by the API and the web app. No imports: the browser bundles this.

/** A calendar day as "2026-12-24", with no time or timezone. Compares correctly as text. */
export type Day = string;

/** keep: something to do more of. stop: something to do less of, where only slips are logged. */
export const KINDS = ["keep", "stop"] as const;
export type Kind = (typeof KINDS)[number];

export const PERIODS = ["day", "week", "month", "year"] as const;
export type Period = (typeof PERIODS)[number];

/** How often a plan can come back. */
export const REPEATS = ["day", "week", "month"] as const;
export type Repeat = (typeof REPEATS)[number];

/** The most a picture can weigh, in bytes. The web app shrinks them to fit. */
export const MAX_PICTURE = 2_000_000;
/** How many go with one note. */
export const MAX_PICTURES = 4;

/** An area's colour, in the order new areas get them. The web app decides what each looks like. */
export const COLORS = [
	"green",
	"yellow",
	"blue",
	"pink",
	"orange",
	"purple",
] as const;
export type Color = (typeof COLORS)[number];
/** What the browser's own colour picker gives. */
export const CUSTOM_COLOR = /^#[0-9a-f]{6}$/;

/** The highest "keep" target. Only daily habits count more than one a day; the rest are ticks. */
export const MAX_TARGET: Record<Period, number> = {
	day: 99,
	week: 7,
	month: 28,
	year: 365,
};
/** The most a habit can count in one day. */
export const MAX_COUNT = 99;
/** The most steps a habit can be worth. */
export const MAX_WEIGHT = 5;
/** The longest something can take: a day. */
export const MAX_MINUTES = 24 * 60;
/** The longest a challenge can run, in days. */
export const MAX_DURATION = 366;
export const FIRST_DAY: Day = "2000-01-01";
/** The most milestones a goal can have, with its finish line. */
export const MAX_MILESTONES = 30;
/** The most steps a plan can have. */
export const MAX_STEPS = 20;

export type Schedule = {
	kind: Kind;
	target: number;
	period: Period;
	since: Day | null;
};
/** Day to count: ticks, glasses of water, or slips. */
export type Entries = Record<Day, number>;
/** Days a habit is on hold, both ends included. No `until` means until it's resumed. */
export type Pause = { from: Day; until: Day | null };
export type Tracked = Schedule & {
	entries: Entries;
	pauses: readonly Pause[];
};

const toDay = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);
const toMs = (day: Day) => Date.parse(`${day}T00:00:00Z`);
const DAY_MS = 86_400_000;

export function isDay(text: string) {
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(text) &&
		!Number.isNaN(toMs(text)) &&
		toDay(toMs(text)) === text
	);
}

export const addDays = (day: Day, n: number) => toDay(toMs(day) + n * DAY_MS);
export const daysBetween = (from: Day, to: Day) =>
	(toMs(to) - toMs(from)) / DAY_MS;

/** The calendar day it is in a timezone. */
export function dayIn(timeZone: string | undefined, at = new Date()): Day {
	const parts = new Intl.DateTimeFormat("en", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(at);
	const get = (type: string) => parts.find((p) => p.type === type)?.value;
	return `${get("year")}-${get("month")}-${get("day")}`;
}

/** The Ethiopian new year's day of year 1. Months have 30 days, then a 13th has 5, or 6 every 4th year. */
const ETHIOPIAN_START = "0008-08-27";

/** The first day of an Ethiopian month, from 1 to 13. Month 14 is the next year's first. */
export const ethiopianMonth = (year: number, month: number): Day =>
	month > 13
		? ethiopianMonth(year + 1, 1)
		: addDays(
				ETHIOPIAN_START,
				365 * (year - 1) + Math.floor(year / 4) + 30 * (month - 1),
			);

/** The Ethiopian date a day falls on. */
export function toEthiopian(day: Day) {
	const year = Math.floor(
		(4 * daysBetween(ETHIOPIAN_START, day) + 1463) / 1461,
	);
	const n = daysBetween(ethiopianMonth(year, 1), day);
	return { year, month: Math.floor(n / 30) + 1, date: (n % 30) + 1 };
}

/** The first day of the period `day` falls in. Weeks start on Monday. */
export function periodStart(day: Day, period: Period): Day {
	if (period === "week")
		return addDays(day, -((new Date(toMs(day)).getUTCDay() + 6) % 7));
	if (period === "month") return `${day.slice(0, 7)}-01`;
	if (period === "year") return `${day.slice(0, 4)}-01-01`;
	return day;
}

/** The last day of the period `day` falls in. */
export function periodEnd(day: Day, period: Period): Day {
	if (period === "day") return day;
	// Far enough to land in the next period, wherever this one starts.
	const next = { week: 7, month: 31, year: 366 }[period];
	return addDays(
		periodStart(addDays(periodStart(day, period), next), period),
		-1,
	);
}

/** Something to do on `day`, and if it repeats, on every one after it that `doneUntil` hasn't passed. */
export type Planned = {
	day: Day;
	repeat: Repeat | null;
	/** The last time that's been done or skipped. Everything up to it is dealt with. */
	doneUntil: Day | null;
};

/** The nth time a plan comes round, from 0. The 31st is the last day of a shorter month. */
function nthTime(start: Day, repeat: Repeat, n: number): Day {
	if (repeat !== "month") return addDays(start, repeat === "week" ? 7 * n : n);
	const [year = 0, month = 0, date = 0] = start.split("-").map(Number);
	const first = toDay(Date.UTC(year, month - 1 + n));
	const length = Number(periodEnd(first, "month").slice(8));
	return addDays(first, Math.min(date, length) - 1);
}

/** Which time a plan came round last, by `day`. */
function timesBy(start: Day, repeat: Repeat, day: Day) {
	if (repeat !== "month")
		return Math.floor(daysBetween(start, day) / (repeat === "week" ? 7 : 1));
	const months = (d: Day) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));
	const n = months(day) - months(start);
	return nthTime(start, repeat, n) > day ? n - 1 : n;
}

/**
 * The day a plan is for, seen from today: the last one that was missed, or the next one. Missing
 * several doesn't pile them up.
 */
export function planDay({ day, repeat, doneUntil }: Planned, today: Day): Day {
	if (!repeat) return day;
	const next =
		doneUntil && doneUntil >= day
			? nthTime(day, repeat, timesBy(day, repeat, doneUntil) + 1)
			: day;
	return next < today
		? nthTime(day, repeat, timesBy(day, repeat, today))
		: next;
}

/** Whether a plan is for `on`, today or later. */
export function isPlannedOn(plan: Planned, on: Day, today: Day) {
	const next = planDay(plan, today);
	if (!plan.repeat || on <= next) return on === next;
	return (
		nthTime(plan.day, plan.repeat, timesBy(plan.day, plan.repeat, on)) === on
	);
}

type Step = { day: Day | null; doneOn: Day | null };

/** A plan that repeats starts its steps over each time it comes round. */
export const isStepDone = (
	plan: Planned,
	{ doneOn }: Pick<Step, "doneOn">,
	today: Day,
) => doneOn !== null && (!plan.repeat || doneOn >= planDay(plan, today));

/** The first day there's something to do for a plan: the plan itself, or a step before it. */
export const nextUp = (
	plan: Planned & { steps: readonly Step[] },
	today: Day,
): Day =>
	plan.steps.reduce(
		(first, step) =>
			step.day && step.day < first && !isStepDone(plan, step, today)
				? step.day
				: first,
		planDay(plan, today),
	);

export const isPaused = (pauses: readonly Pause[], day: Day) =>
	pauses.some((p) => p.from <= day && (!p.until || day <= p.until));

/** A weekly, monthly or yearly habit is ticked at most once a day, whatever was stored before. */
const amount = ({ kind, period }: Schedule, n: number) =>
	kind === "keep" && period !== "day" ? Math.min(n, 1) : n;

/** How often it happened in the period `day` falls in. */
export function countIn(habit: Tracked, day: Day) {
	const start = periodStart(day, habit.period);
	let sum = 0;
	for (const [d, n] of Object.entries(habit.entries))
		if (periodStart(d, habit.period) === start) sum += amount(habit, n);
	return sum;
}

/** Totals per period start, up to `day` and ignoring anything before `since`. */
function totalsTo(habit: Tracked, day: Day) {
	const { period, since, entries } = habit;
	const from = since && periodStart(since, period);
	const totals = new Map<Day, number>();
	for (const [d, n] of Object.entries(entries)) {
		const start = periodStart(d, period);
		if (d <= day && (!from || start >= from))
			totals.set(start, (totals.get(start) ?? 0) + amount(habit, n));
	}
	return totals;
}

/** Days from `from` to `to` that were paused and have nothing logged. */
function pausedDays({ pauses, entries }: Tracked, from: Day, to: Day) {
	let n = 0;
	if (pauses.length)
		for (let d = from; d <= to; d = addDays(d, 1))
			if (!entries[d] && isPaused(pauses, d)) n++;
	return n;
}

/**
 * How a period went. A pause excuses a miss only if ticking every paused day would have hit the
 * target, so a week off doesn't write off a whole year.
 */
function verdict(habit: Tracked, start: Day, total: number) {
	const { kind, target, period } = habit;
	if (kind === "stop") return total <= target ? "hit" : "missed";
	if (total >= target) return "hit";
	const paused = pausedDays(habit, start, periodEnd(start, period));
	const excused = period === "day" ? paused > 0 : total + paused >= target;
	return excused ? "excused" : "missed";
}

const before = (start: Day, period: Period) =>
	periodStart(addDays(start, -1), period);

/** Slip days since the start, then `day` itself: the stretches between them are the clean runs. */
const slipsTo = ({ since, entries }: Tracked, day: Day) =>
	Object.keys(entries)
		.filter((d) => d <= day && d >= (since ?? day))
		.sort();

/**
 * The run of days, weeks, months or years as it stood on `day`.
 * keep: periods in a row that hit the target. The current one counts once hit, and never breaks the
 * run while it's unfinished. Excused periods neither count nor break it.
 * stop, not at all: days since the last slip, or since `since`.
 * stop, at most N: finished periods in a row within the limit; going over ends the run at once.
 */
export function habitStreak(habit: Tracked, day: Day) {
	const { kind, target, period, since } = habit;
	if (kind === "stop" && target === 0) {
		const last = slipsTo(habit, day).at(-1) ?? since ?? day;
		return Math.max(0, daysBetween(last, day));
	}
	const totals = totalsTo(habit, day);
	const now = periodStart(day, period);
	const current = verdict(habit, now, totals.get(now) ?? 0);
	if (kind === "stop" && current === "missed") return 0;
	let run = kind === "keep" && current === "hit" ? 1 : 0;
	// "stop" always has a start. "keep" without one ends at the first miss, before any history.
	const from = since ? periodStart(since, period) : "";
	for (let p = before(now, period); p >= from; p = before(p, period)) {
		const v = verdict(habit, p, totals.get(p) ?? 0);
		if (v === "missed") break;
		if (v === "hit") run++;
	}
	return run;
}

/**
 * The longest run, and how many periods went to plan. `created` is the day the habit was added.
 * For "keep", the first and current periods only count if they hit: neither was a full chance.
 * With `from`, `hits` and `total` leave out the periods before the one it falls in.
 */
export function habitRecord(
	habit: Tracked,
	created: Day,
	day: Day,
	from: Day = FIRST_DAY,
) {
	const { kind, target, period, since } = habit;
	let longest = habitStreak(habit, day);

	if (kind === "stop" && target === 0) {
		const start = since ?? day;
		const slips = slipsTo(habit, day);
		let last = start;
		for (const d of slips) {
			longest = Math.max(longest, daysBetween(last, d) - 1);
			last = d;
		}
		const counted = from > start ? from : start;
		const total = Math.max(0, daysBetween(counted, day) + 1);
		const slipped = slips.filter((d) => d >= counted).length;
		return { longest, hits: total - slipped, total };
	}

	const totals = totalsTo(habit, day);
	const now = periodStart(day, period);
	const first = periodStart(
		since ?? [created, ...totals.keys()].sort()[0] ?? day,
		period,
	);
	let hits = 0;
	let total = 0;
	let run = 0;
	for (let p = first; p <= now; p = addDays(periodEnd(p, period), 1)) {
		const v = verdict(habit, p, totals.get(p) ?? 0);
		if (v === "excused") continue;
		if (kind === "keep" && v === "missed" && (p === first || p === now))
			continue;
		if (kind === "stop" && v === "hit" && p === now) continue;
		run = v === "hit" ? run + 1 : 0;
		longest = Math.max(longest, run);
		if (p < periodStart(from, period)) continue;
		total++;
		if (v === "hit") hits++;
	}
	return { longest, hits, total };
}

/**
 * What a weekly, monthly or yearly habit still needs, or null if it's safe. `spare` is how many days
 * could still be missed: 0 means every one left, and below 0 is too late.
 */
export function due(habit: Tracked, day: Day) {
	const { kind, target, period, entries, pauses } = habit;
	if (kind === "stop" || period === "day") return null;
	const by = periodEnd(day, period);
	const needed =
		target -
		countIn(habit, day) -
		pausedDays(habit, periodStart(day, period), by);
	if (needed <= 0) return null;
	let open = 0;
	for (let d = day; d <= by; d = addDays(d, 1))
		if (!entries[d] && !isPaused(pauses, d)) open++;
	return { needed, by, spare: open - needed };
}

/** How often it happened from one day to another, both included. */
export function countBetween(entries: Entries, from: Day, to: Day) {
	let sum = 0;
	for (const [d, n] of Object.entries(entries))
		if (d >= from && d <= to) sum += n;
	return sum;
}

/** Runs of days that weren't zero. An unfinished today doesn't break the current one. */
export function dayStreaks(days: ReadonlySet<Day>, today: Day) {
	let longest = 0;
	let run = 0;
	for (const d of [...days].sort()) {
		run = days.has(addDays(d, -1)) ? run + 1 : 1;
		longest = Math.max(longest, run);
	}
	let current = 0;
	for (
		let d = days.has(today) ? today : addDays(today, -1);
		days.has(d);
		d = addDays(d, -1)
	)
		current++;
	return { current, longest };
}

type History = {
	habits: readonly { areaId: string | null; kind: Kind; entries: Entries }[];
	wins: readonly { areaId: string | null; day: Day }[];
};

/**
 * How many things were done each day, in one area, outside any area (null) or in all. Any of them
 * stops the day being a zero.
 * A habit is one thing however often it's ticked. Slips don't count, and neither does a clean day.
 */
export function doneByDay({ habits, wins }: History, areaId?: string | null) {
	const here = (item: { areaId: string | null }) =>
		areaId === undefined || item.areaId === areaId;
	const done: Entries = {};
	const add = (day: Day) => {
		done[day] = (done[day] ?? 0) + 1;
	};
	for (const h of habits)
		if (h.kind === "keep" && here(h))
			for (const day of Object.keys(h.entries)) add(day);
	for (const w of wins) if (here(w)) add(w.day);
	return done;
}

/**
 * What was done in an area (null for outside any), week by week and day by day, newest first. Slips
 * aren't something done.
 */
export function doneByWeek<
	H extends History["habits"][number],
	W extends History["wins"][number],
>(
	{ habits, wins }: { habits: readonly H[]; wins: readonly W[] },
	areaId: string | null,
) {
	const weeks: { week: Day; days: { day: Day; habits: H[]; wins: W[] }[] }[] =
		[];
	for (const day of Object.keys(doneByDay({ habits, wins }, areaId))
		.sort()
		.reverse()) {
		const week = periodStart(day, "week");
		if (weeks.at(-1)?.week !== week) weeks.push({ week, days: [] });
		weeks.at(-1)?.days.push({
			day,
			habits: habits.filter(
				(h) => h.kind === "keep" && h.areaId === areaId && h.entries[day],
			),
			wins: wins.filter((w) => w.areaId === areaId && w.day === day),
		});
	}
	return weeks;
}

type Goal<M> = { name: string | null; milestones: readonly M[] };

/** A goal's last milestone, unless it's open-ended: those have a name of their own. */
export const finishLine = <M>({ name, milestones }: Goal<M>) =>
	name === null ? milestones.at(-1) : undefined;

/**
 * The milestone a goal is on: the first that isn't reached. None once the finish line is, even if
 * one before it was skipped.
 */
export const nextMilestone = <M extends { reachedOn: Day | null }>(
	goal: Goal<M>,
) =>
	finishLine(goal)?.reachedOn
		? undefined
		: goal.milestones.find((m) => !m.reachedOn);

type Steps = Record<Day, { forward: number; back: number }>;

/**
 * Each day's counter: steps forward for what was done, steps back for slips and setbacks. A habit
 * moves it by its weight once a day, however often it's logged, and a one-off or a setback by 1. It never decides whether a day
 * is a zero: only `doneByDay` does. Takes an area the way `doneByDay` does.
 */
export function stepsByDay(
	{
		habits,
		wins,
		setbacks = [],
	}: {
		habits: readonly {
			areaId?: string | null;
			kind: Kind;
			weight: number;
			entries: Entries;
		}[];
		wins: readonly { areaId?: string | null; day: Day }[];
		/** Missing from someone else's, since they're private. */
		setbacks?: readonly { areaId?: string | null; day: Day }[];
	},
	areaId?: string | null,
) {
	const here = (item: { areaId?: string | null }) =>
		areaId === undefined || item.areaId === areaId;
	const steps: Steps = {};
	const on = (day: Day) => {
		steps[day] ??= { forward: 0, back: 0 };
		return steps[day];
	};
	for (const { kind, weight, entries } of habits.filter(here))
		for (const day of Object.keys(entries))
			on(day)[kind === "keep" ? "forward" : "back"] += weight;
	for (const { day } of wins.filter(here)) on(day).forward += 1;
	for (const { day } of setbacks.filter(here)) on(day).back += 1;
	return steps;
}

/** Steps added up from one day to another, both included. */
export function sumSteps(steps: Steps, from: Day, to: Day) {
	const sum = { forward: 0, back: 0 };
	for (const [d, { forward, back }] of Object.entries(steps))
		if (d >= from && d <= to) {
			sum.forward += forward;
			sum.back += back;
		}
	return sum;
}

/** 0 is Monday. */
export const weekdayOf = (day: Day) =>
	daysBetween(periodStart(day, "week"), day);

/** The average counter for each weekday, Monday first. Needs at least a week. */
export function stepsByWeekday(steps: Steps, from: Day, to: Day) {
	const sums = Array.from({ length: 7 }, () => ({ net: 0, days: 0 }));
	for (let d = from; d <= to; d = addDays(d, 1)) {
		const sum = sums[weekdayOf(d)];
		if (!sum) continue;
		sum.net += (steps[d]?.forward ?? 0) - (steps[d]?.back ?? 0);
		sum.days++;
	}
	return sums.map(({ net, days }) => (days ? net / days : 0));
}

/** The weekday a daily habit is missed on most, 0 for Monday, or null if none stands out. */
export function weakWeekday(habit: Tracked, from: Day, to: Day) {
	const misses = Array(7).fill(0) as number[];
	for (let d = from; d <= to; d = addDays(d, 1))
		if ((habit.entries[d] ?? 0) < habit.target && !isPaused(habit.pauses, d))
			misses[weekdayOf(d)] = (misses[weekdayOf(d)] ?? 0) + 1;
	const most = Math.max(...misses);
	const all = misses.reduce((a, b) => a + b, 0);
	// Half as many again as an even spread would give it.
	return most >= 3 && most * 7 >= all * 1.5 ? misses.indexOf(most) : null;
}

/** An area as a habit of its own: at least one thing done in it a day, whether a habit or a one-off. */
export const areaAsHabit = (history: History, areaId: string): Tracked => ({
	kind: "keep",
	target: 1,
	period: "day",
	since: null,
	entries: doneByDay(history, areaId),
	pauses: [],
});

/** Days in a row with something done in the area. */
export const areaStreak = (history: History, areaId: string, day: Day) =>
	habitStreak(areaAsHabit(history, areaId), day);

/** Whether the streak is safe for now: the target's already hit this period, or the limit isn't passed. */
export const isSafe = (habit: Tracked, day: Day) =>
	habit.kind === "keep"
		? countIn(habit, day) >= habit.target
		: countIn(habit, day) <= habit.target;

/** The runs of days without a zero that earn a badge. */
export const BADGES = [3, 7, 14, 30, 60, 100, 200, 365, 500, 1000] as const;

/**
 * What a challenge asks for. keep: every day (`target` times that day) or `target` days a week.
 * stop: not at all.
 */
export type Challenge = {
	kind: Kind;
	target: number;
	period: Period;
	startsOn: Day;
	endsOn: Day;
};

/** The most days anyone can score. Weeks run from the first day, whatever weekday that is. */
export function challengeTotal({
	period,
	target,
	startsOn,
	endsOn,
}: Challenge) {
	const days = daysBetween(startsOn, endsOn) + 1;
	if (period !== "week") return days;
	return Math.floor(days / 7) * target + Math.min(days % 7, target);
}

/**
 * The days that count for one person, oldest first. Extra days in a week don't, so nobody gets ahead
 * by overdoing it. A clean day counts once it's over, and only from the day they started.
 */
export function challengeDays(
	{ kind, target, period, startsOn, endsOn }: Challenge,
	{ since, entries }: { since: Day | null; entries: Entries },
	today: Day,
): Day[] {
	const days: Day[] = [];
	if (kind === "stop") {
		const from = since && since > startsOn ? since : startsOn;
		for (let d = from; d <= endsOn && d < today; d = addDays(d, 1))
			if (!entries[d]) days.push(d);
		return days;
	}
	const weeks = new Map<number, number>();
	for (const d of Object.keys(entries).sort()) {
		if (d < startsOn || d > endsOn) continue;
		if (period === "day") {
			if ((entries[d] ?? 0) >= target) days.push(d);
			continue;
		}
		const week = Math.floor(daysBetween(startsOn, d) / 7);
		const n = weeks.get(week) ?? 0;
		weeks.set(week, n + 1);
		if (n < target) days.push(d);
	}
	return days;
}
