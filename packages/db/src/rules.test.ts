import assert from "node:assert/strict";
import { test } from "node:test";
import {
	addDays,
	areaAsHabit,
	areaStreak,
	challengeDays,
	challengeTotal,
	countIn,
	dayIn,
	dayStreaks,
	doneByDay,
	doneByWeek,
	due,
	type Entries,
	ethiopianMonth,
	finishLine,
	habitRecord,
	isDay,
	isPlannedOn,
	isSafe,
	isStepDone,
	nextMilestone,
	nextUp,
	type Pause,
	periodEnd,
	periodStart,
	planDay,
	type Schedule,
	stepsByDay,
	stepsByWeekday,
	habitStreak as streakOf,
	sumSteps,
	toEthiopian,
	weakWeekday,
} from "./rules.ts";

const T = "2026-12-24"; // a Thursday
const on = (...days: string[]): Entries =>
	Object.fromEntries(days.map((d) => [d, 1]));
const ago = (...ns: number[]) => on(...ns.map((n) => addDays(T, -n)));
const keep = (
	target: number,
	period: Schedule["period"],
	since: string | null = null,
): Schedule => ({ kind: "keep", target, period, since });
const stop = (
	target: number,
	period: Schedule["period"],
	since: string,
): Schedule => ({ kind: "stop", target, period, since });

const habitStreak = (
	schedule: Schedule,
	entries: Entries,
	day: string,
	...pauses: Pause[]
) => streakOf({ ...schedule, entries, pauses }, day);

test("days and periods", () => {
	assert.ok(isDay("2028-02-29"));
	for (const bad of ["2026-02-30", "2026-2-3", "nope", "2026-13-01"])
		assert.ok(!isDay(bad), bad);
	assert.equal(addDays("2026-03-01", -1), "2026-02-28");
	assert.equal(periodStart(T, "week"), "2026-12-21");
	assert.equal(periodStart("2026-12-27", "week"), "2026-12-21"); // Sunday ends the week
	assert.equal(periodStart(T, "month"), "2026-12-01");
	assert.equal(periodStart(T, "year"), "2026-01-01");
	assert.equal(periodEnd(T, "week"), "2026-12-27");
	assert.equal(periodEnd("2028-02-10", "month"), "2028-02-29");
	assert.equal(periodEnd("2028-01-01", "year"), "2028-12-31");
	const at = new Date("2026-12-24T22:30:00Z");
	assert.equal(dayIn("Africa/Addis_Ababa", at), "2026-12-25");
	assert.equal(dayIn("America/New_York", at), "2026-12-24");
});

test("zero days: today can still be saved, yesterday can't", () => {
	const s = (e: Entries) => dayStreaks(new Set(Object.keys(e)), T);
	assert.deepEqual(s({}), { current: 0, longest: 0 });
	assert.deepEqual(s(ago(1, 2)), { current: 2, longest: 2 });
	assert.deepEqual(s(ago(2, 3, 4)), { current: 0, longest: 3 });
	assert.deepEqual(s(ago(0, 1, 3, 4, 5)), { current: 2, longest: 3 });
});

test("keep, daily", () => {
	assert.equal(habitStreak(keep(1, "day"), ago(1, 2, 4), T), 2);
	assert.equal(habitStreak(keep(1, "day"), ago(0, 1, 2), T), 3);
	assert.equal(habitStreak(keep(1, "day"), ago(2, 3), T), 0);
	// Seen from an earlier day, later ticks don't count.
	assert.equal(habitStreak(keep(1, "day"), ago(0, 1, 2), addDays(T, -1)), 2);
});

test("keep, X per week, month and year", () => {
	const gym = keep(2, "week");
	const twoWeeks = on("2026-12-07", "2026-12-13", "2026-12-14", "2026-12-15");
	assert.equal(habitStreak(gym, twoWeeks, T), 2); // this week is unfinished
	assert.equal(habitStreak(gym, { ...twoWeeks, ...ago(0) }, T), 2); // 1 of 2
	assert.equal(habitStreak(gym, { ...twoWeeks, ...ago(0, 1) }, T), 3);
	assert.equal(habitStreak(gym, on("2026-12-07", "2026-12-08"), T), 0); // missed last week
	assert.equal(
		habitStreak(keep(1, "month"), on("2026-10-31", "2026-11-01"), T),
		2,
	);
	assert.equal(habitStreak(keep(1, "year"), on("2025-01-01", T), T), 2);
	assert.equal(
		countIn({ ...gym, entries: twoWeeks, pauses: [] }, "2026-12-10"),
		2,
	);
});

test("changing the schedule starts a new streak but keeps this period's progress", () => {
	const e = on("2026-12-07", "2026-12-14", "2026-12-21", "2026-12-23");
	assert.equal(habitStreak(keep(1, "week"), e, T), 3);
	assert.equal(habitStreak(keep(2, "week", T), e, T), 1);
});

test("stop, not at all: days since the last slip", () => {
	const smoking = stop(0, "day", "2026-12-04");
	assert.equal(habitStreak(smoking, {}, T), 20);
	assert.equal(habitStreak(smoking, ago(3), T), 3);
	assert.equal(habitStreak(smoking, ago(0), T), 0);
	assert.equal(habitStreak(smoking, on("2026-12-01"), T), 20); // before it started
	assert.equal(habitStreak(stop(0, "day", T), {}, T), 0);
});

test("stop, at most N: finished periods within the limit", () => {
	const takeaway = stop(2, "week", "2026-12-01");
	assert.equal(habitStreak(takeaway, {}, T), 3);
	assert.equal(habitStreak(takeaway, { "2026-12-22": 2 }, T), 3);
	assert.equal(habitStreak(takeaway, { "2026-12-22": 3 }, T), 0); // over: ends at once
	assert.equal(habitStreak(takeaway, { "2026-12-08": 3 }, T), 1);
});

test("areas: habits and one-offs both feed the streak; slips and clean days don't", () => {
	const habit = (
		kind: "keep" | "stop",
		entries: Entries,
		areaId = "health",
	) => ({
		areaId,
		kind,
		entries,
	});
	const tracked = {
		habits: [
			habit("keep", ago(2, 4)),
			habit("stop", ago(3)),
			habit("keep", ago(0), "work"),
		],
		wins: [{ areaId: "health", day: addDays(T, -1) }],
	};
	assert.equal(areaStreak(tracked, "health", T), 2);
	assert.equal(areaStreak(tracked, "work", T), 1);
	assert.equal(isSafe(areaAsHabit(tracked, "health"), T), false); // nothing yet today
	assert.equal(isSafe(areaAsHabit(tracked, "work"), T), true);
	assert.deepEqual(doneByDay(tracked, null), {}); // everything is in an area
	assert.deepEqual(Object.keys(doneByDay(tracked)).sort(), [
		"2026-12-20",
		"2026-12-22",
		"2026-12-23",
		T,
	]);
});

test("a streak is safe once the target is hit, or while the limit isn't passed", () => {
	const safe = (schedule: Schedule, entries: Entries) =>
		isSafe({ ...schedule, entries, pauses: [] }, T);
	assert.equal(safe(keep(2, "week"), ago(0)), false);
	assert.equal(safe(keep(2, "week"), ago(0, 1)), true);
	assert.equal(safe(stop(0, "day", T), {}), true);
	assert.equal(safe(stop(0, "day", T), { [T]: 1 }), false);
	assert.equal(safe(stop(2, "week", T), { [T]: 2 }), true);
});

test("steps: a habit moves the day by its weight once, and slips take it back", () => {
	const steps = stepsByDay({
		habits: [
			{ kind: "keep", weight: 1, entries: { [T]: 8 } }, // glasses of water
			{ kind: "keep", weight: 3, entries: { [T]: 1 } },
			{ kind: "stop", weight: 2, entries: { [T]: 4, "2026-12-01": 1 } },
		],
		wins: [{ day: T }, { day: T }],
		setbacks: [{ day: T }],
	});
	assert.deepEqual(steps, {
		[T]: { forward: 6, back: 3 },
		"2026-12-01": { forward: 0, back: 2 },
	});
});

test("several a day: the streak needs all of them, the day needs one", () => {
	const water = keep(8, "day");
	const e = { [T]: 3, [addDays(T, -1)]: 8, [addDays(T, -2)]: 9 };
	assert.equal(habitStreak(water, e, T), 2);
	assert.equal(habitStreak(water, { ...e, [T]: 8 }, T), 3);
	assert.equal(habitStreak(water, { ...e, [addDays(T, -1)]: 7 }, T), 0);
	const habits = [{ areaId: null, kind: "keep" as const, entries: e }];
	assert.equal(doneByDay({ habits, wins: [] })[T], 1);
	// Turned into a weekly habit, 8 glasses in a day is one tick.
	const weekly = { ...keep(3, "week"), entries: { [T]: 8 }, pauses: [] };
	assert.equal(countIn(weekly, T), 1);
	assert.equal(habitStreak(stop(2, "day", addDays(T, -3)), { [T]: 2 }, T), 3);
});

test("a pause freezes the streak", () => {
	const trip = { from: addDays(T, -5), until: addDays(T, -2) };
	const e = ago(1, 6, 7);
	assert.equal(habitStreak(keep(1, "day"), e, T), 1);
	assert.equal(habitStreak(keep(1, "day"), e, T, trip), 3);
	// Still on hold, then the first day back is missed.
	const open = { from: addDays(T, -5), until: null };
	assert.equal(habitStreak(keep(1, "day"), ago(6, 7), T, open), 2);
	const back = { from: addDays(T, -5), until: addDays(T, -3) };
	assert.equal(habitStreak(keep(1, "day"), ago(6, 7), T, back), 0);
});

test("a pause only excuses what it could explain", () => {
	const gym = keep(3, "week");
	const good = on("2026-12-07", "2026-12-08", "2026-12-09");
	const ill = { from: "2026-12-16", until: "2026-12-20" };
	assert.equal(habitStreak(gym, { ...good, ...on("2026-12-14") }, T), 0);
	assert.equal(habitStreak(gym, { ...good, ...on("2026-12-14") }, T, ill), 1);
	const oneDay = { from: "2026-12-16", until: "2026-12-16" };
	assert.equal(
		habitStreak(gym, { ...good, ...on("2026-12-14") }, T, oneDay),
		0,
	);
	// A week off doesn't excuse a year with 1 of 12.
	const yearly = { ...on("2024-01-01"), ...on("2025-03-01") };
	assert.equal(
		habitStreak(keep(12, "year"), yearly, T, {
			from: "2025-06-01",
			until: "2025-06-07",
		}),
		0,
	);
});

test("what's still needed this week", () => {
	const gym = (entries: Entries, ...pauses: Pause[]) =>
		due({ ...keep(3, "week"), entries, pauses }, T);
	const by = "2026-12-27"; // Thursday to Sunday is 4 days
	assert.deepEqual(gym({}), { needed: 3, by, spare: 1 });
	assert.deepEqual(gym(ago(0)), { needed: 2, by, spare: 1 });
	assert.deepEqual(gym({}, { from: "2026-12-27", until: null }), {
		needed: 2,
		by,
		spare: 1,
	});
	assert.equal(gym(ago(1, 2, 3)), null);
	const late = { ...keep(5, "week"), entries: {}, pauses: [] };
	assert.equal(due(late, T)?.spare, -1);
	assert.equal(due({ ...keep(8, "day"), entries: {}, pauses: [] }, T), null);
});

test("a habit's record", () => {
	const record = (s: Schedule, entries: Entries, created: string) =>
		habitRecord({ ...s, entries, pauses: [] }, created, T);
	assert.deepEqual(record(keep(1, "day"), ago(1, 2, 3, 5, 6), addDays(T, -7)), {
		longest: 3,
		hits: 5,
		total: 6, // not the first day, nor today: both are unticked
	});
	assert.deepEqual(record(keep(1, "week"), {}, T), {
		longest: 0,
		hits: 0,
		total: 0,
	});
	const smoking = stop(0, "day", addDays(T, -20));
	assert.deepEqual(record(smoking, ago(5, 8), T), {
		longest: 11,
		hits: 19,
		total: 21,
	});
	assert.deepEqual(
		record(stop(2, "week", "2026-12-01"), { "2026-12-08": 3 }, T),
		{
			longest: 1,
			hits: 2,
			total: 3,
		},
	);
});

test("challenges: what counts, and out of how many", () => {
	const ten = { startsOn: "2026-12-01", endsOn: "2026-12-10" };
	const day = (n: number) => addDays(ten.startsOn, n - 1);
	const entries = { [day(0)]: 1, [day(1)]: 1, [day(2)]: 3, [day(3)]: 1 };
	const did = { since: null, entries: { ...entries, [day(11)]: 1 } };

	const daily = { ...ten, kind: "keep", target: 1, period: "day" } as const;
	assert.equal(challengeTotal(daily), 10);
	assert.deepEqual(challengeDays(daily, did, T), [day(1), day(2), day(3)]);
	assert.deepEqual(challengeDays({ ...daily, target: 3 }, did, T), [day(2)]);

	// Two a week over a week and three days: a third day in the same week adds nothing.
	const weekly = { ...daily, target: 2, period: "week" } as const;
	assert.equal(challengeTotal(weekly), 4);
	assert.deepEqual(challengeDays(weekly, did, T), [day(1), day(2)]);

	// Slips lose their day, today isn't over, and nobody is clean before they started.
	const quit = { ...ten, kind: "stop", target: 0, period: "day" } as const;
	const slipped = { since: day(2), entries: { [day(4)]: 2 } };
	assert.deepEqual(challengeDays(quit, slipped, day(6)), [
		day(2),
		day(3),
		day(5),
	]);
	assert.equal(challengeDays(quit, slipped, T).length, 8);
});

test("the Ethiopian calendar", () => {
	assert.deepEqual(toEthiopian(T), { year: 2019, month: 4, date: 15 });
	assert.equal(ethiopianMonth(2019, 1), "2026-09-11");
	assert.equal(ethiopianMonth(2016, 1), "2023-09-12"); // after a leap year
	assert.equal(ethiopianMonth(2018, 14), ethiopianMonth(2019, 1));

	// Every day for 60 years, against the engine's own.
	const intl = new Intl.DateTimeFormat("en-u-ca-ethiopic", {
		timeZone: "UTC",
		year: "numeric",
		month: "numeric",
		day: "numeric",
	});
	for (let d = "2000-01-01"; d < "2060-01-01"; d = addDays(d, 1)) {
		const parts = intl.formatToParts(new Date(`${d}T00:00:00Z`));
		const get = (type: string) =>
			Number(parts.find((p) => p.type === type)?.value);
		const { year, month, date } = toEthiopian(d);
		assert.deepEqual(
			[year, month, date],
			[get("year"), get("month"), get("day")],
			d,
		);
		assert.equal(addDays(ethiopianMonth(year, month), date - 1), d);
	}
});

test("progress: looking back over part of the history", () => {
	const daily = { ...keep(1, "day"), entries: ago(1, 2, 3, 10), pauses: [] };
	const created = addDays(T, -20);
	assert.equal(habitRecord(daily, created, T).hits, 4);
	// Today isn't done, so it doesn't count yet: 3 of the 6 days before it.
	assert.deepEqual(habitRecord(daily, created, T, addDays(T, -6)), {
		longest: 3,
		hits: 3,
		total: 6,
	});
	const quit = { ...stop(0, "day", created), entries: ago(2, 15), pauses: [] };
	const lately = habitRecord(quit, created, T, addDays(T, -9));
	assert.deepEqual([lately.hits, lately.total], [9, 10]);

	// A Thursday has 2 steps, a Wednesday slips. Another area isn't added in.
	const steps = stepsByDay(
		{
			habits: [
				{ areaId: "a", kind: "keep", weight: 2, entries: ago(0, 7) },
				{ areaId: "a", kind: "stop", weight: 1, entries: ago(1) },
			],
			wins: [{ areaId: "b", day: T }],
		},
		"a",
	);
	const from = addDays(T, -13);
	assert.deepEqual(sumSteps(steps, from, T), { forward: 4, back: 1 });
	assert.deepEqual(stepsByWeekday(steps, from, T), [0, 0, -0.5, 2, 0, 0, 0]);

	// Every day for 4 weeks but the Sundays.
	const all = Array.from({ length: 28 }, (_, i) => i + 1);
	const but = (skip: (n: number) => boolean) => ({
		...daily,
		entries: ago(...all.filter((n) => !skip(n))),
	});
	const start = addDays(T, -28);
	const end = addDays(T, -1);
	assert.equal(
		weakWeekday(
			but((n) => n % 7 === 4),
			start,
			end,
		),
		6,
	);
	assert.equal(
		weakWeekday(
			but(() => true),
			start,
			end,
		),
		null,
	);
	assert.equal(
		weakWeekday(
			but(() => false),
			start,
			end,
		),
		null,
	);
});

test("a plan is up when a step is, and one that repeats starts its steps over", () => {
	const once = { day: "2026-12-28", repeat: null, doneUntil: null };
	const step = (day: string | null, doneOn: string | null = null) => ({
		day,
		doneOn,
	});
	assert.equal(nextUp({ ...once, steps: [step(null)] }, T), "2026-12-28");
	const steps = [step("2026-12-26"), step("2026-12-25"), step("2026-12-30")];
	assert.equal(nextUp({ ...once, steps }, T), "2026-12-25");
	steps[1] = step("2026-12-25", T);
	assert.equal(nextUp({ ...once, steps }, T), "2026-12-26");

	const daily = { day: "2026-12-01", repeat: "day" as const, doneUntil: null };
	assert.ok(isStepDone(once, step(null, "2026-12-01"), T));
	assert.ok(isStepDone(daily, step(null, T), T));
	assert.ok(!isStepDone(daily, step(null, addDays(T, -1)), T));
	assert.ok(!isStepDone(daily, step(null), T));
});

test("a plan that repeats comes round again once it's done, and never piles up", () => {
	const plan = (
		day: string,
		repeat: "day" | "week" | "month" | null,
		doneUntil: string | null = null,
	) => ({ day, repeat, doneUntil });
	// Just once: it stays where it was put.
	assert.equal(planDay(plan("2026-12-20", null), T), "2026-12-20");
	// Every Monday, from the 7th.
	const monday = "2026-12-07";
	assert.equal(planDay(plan("2026-12-28", "week"), T), "2026-12-28");
	assert.equal(planDay(plan(monday, "week"), T), "2026-12-21"); // three missed, one shown
	assert.equal(planDay(plan(monday, "week", "2026-12-21"), T), "2026-12-28");
	assert.equal(planDay(plan(monday, "week", T), T), "2026-12-28"); // done late
	assert.equal(planDay(plan(monday, "week", "2026-12-28"), T), "2027-01-04"); // done early
	assert.equal(planDay(plan(monday, "day"), T), T);
	assert.equal(planDay(plan(monday, "day", T), T), addDays(T, 1));
	// The 31st is the last day of a shorter month, without drifting.
	const last = "2026-01-31";
	assert.equal(planDay(plan(last, "month", last), "2026-02-01"), "2026-02-28");
	assert.equal(
		planDay(plan(last, "month", "2026-02-28"), "2026-03-01"),
		"2026-03-31",
	);
	assert.equal(planDay(plan(last, "month"), "2026-03-30"), "2026-02-28");
	assert.equal(
		planDay(plan("2026-11-15", "month", "2026-12-15"), T),
		"2027-01-15",
	);

	const weekly = plan(monday, "week", "2026-12-28");
	const days = (p: ReturnType<typeof plan>) =>
		Array.from({ length: 21 }, (_, i) => addDays(T, i)).filter((d) =>
			isPlannedOn(p, d, T),
		);
	assert.deepEqual(days(weekly), ["2027-01-04", "2027-01-11"]);
	assert.deepEqual(days(plan("2026-12-30", null)), ["2026-12-30"]);
	assert.deepEqual(days(plan("2026-12-31", "month")), ["2026-12-31"]);
	assert.equal(days(plan("2027-01-05", "day")).length, 9);
});

test("what was done comes week by week, newest first, without slips", () => {
	const habits = [
		{ name: "Walk", areaId: "a", kind: "keep" as const, entries: ago(0, 2, 7) },
		{ name: "Smoke", areaId: "a", kind: "stop" as const, entries: ago(1) },
		{ name: "Read", areaId: null, kind: "keep" as const, entries: ago(0) },
	];
	const wins = [
		{ text: "Ran", areaId: "a", day: T },
		{ text: "Call", areaId: null, day: addDays(T, -21) },
	];
	const said = (areaId: string | null) =>
		doneByWeek({ habits, wins }, areaId).map(({ week, days }) => [
			week,
			days.map((d) => [
				d.day,
				...d.wins.map((w) => w.text),
				...d.habits.map((h) => h.name),
			]),
		]);
	assert.deepEqual(said("a"), [
		[
			"2026-12-21",
			[
				[T, "Ran", "Walk"],
				["2026-12-22", "Walk"],
			],
		],
		["2026-12-14", [["2026-12-17", "Walk"]]],
	]);
	assert.deepEqual(said(null), [
		["2026-12-21", [[T, "Read"]]],
		["2026-11-30", [["2026-12-03", "Call"]]],
	]);
});

test("a goal is on its first open milestone, and done at the finish line", () => {
	const goal = (name: string | null, reached: boolean[]) => ({
		name,
		milestones: reached.map((yes, n) => ({ n, reachedOn: yes ? T : null })),
	});
	const at = (...reached: boolean[]) => nextMilestone(goal(null, reached))?.n;
	assert.equal(at(false, false), 0);
	assert.equal(at(true, false, false), 1);
	assert.equal(at(false, true, false), 0); // one was opened again
	assert.equal(at(true, true), undefined);
	assert.equal(at(false, true), undefined); // finished anyway
	// One that's open-ended has no finish line, so its last milestone is like any other.
	assert.equal(finishLine(goal(null, [true, false]))?.n, 1);
	assert.equal(finishLine(goal("Piano", [true, false])), undefined);
	assert.equal(nextMilestone(goal("Piano", [false, true]))?.n, 0);
	assert.equal(nextMilestone(goal("Piano", [])), undefined);
});
