import assert from "node:assert/strict";
import { test } from "node:test";
import * as c from "./changes.ts";

const T = "2026-12-24";
const empty: c.Data = {
	areas: [],
	habits: [],
	wins: [],
	setbacks: [],
	unticked: { wins: [], setbacks: [] },
	plans: [],
	goals: [],
};
const step = {
	id: "s1",
	text: "Buy  paint",
	day: T,
	time: "14:30",
	winId: null,
	doneOn: null,
};
const plan = {
	id: "p1",
	areaId: "a1",
	day: T,
	text: "Paint",
	repeat: null,
	doneUntil: null,
	countSteps: true,
	steps: [step],
};
/** What the next time round is called, if there is one. */
const next = { id: "p2", stepIds: ["s2"] };
const goal = {
	id: "g1",
	areaId: null,
	name: null,
	start: "Here",
	startedOn: T,
	aimFor: null,
	milestones: [{ id: "m1", text: "There" }],
};

/** Applies it twice, as happens when the server's answer already has it in. */
function twice<I>(change: c.Change<I>, data: c.Data, input: I) {
	const once = change(data, input);
	const again = change(once, input);
	const plain = (d: c.Data) =>
		JSON.stringify(d, (key, value) => (key === "loggedAt" ? null : value));
	assert.equal(plain(again), plain(once));
	return once;
}

test("a plan and its steps, ticked, finished and undone before any of it is saved", () => {
	let data = twice(c.addPlan, empty, plan);
	data = twice(c.tickStep, data, {
		id: "p1",
		stepId: "s1",
		day: T,
		winId: "w1",
	});
	assert.equal(data.plans[0]?.steps[0]?.doneOn, T);
	assert.equal(data.wins[0]?.text, "Buy paint");
	const [before] = data.plans;
	assert.ok(before);

	data = twice(c.finishPlan, data, { id: "p1", day: T, winId: "w2", next });
	assert.deepEqual(data.plans, [{ ...before, winId: "w2" }]);
	assert.equal(data.wins.length, 2);
	data = twice(c.removeWin, data, { id: "w2" });
	assert.deepEqual(data.plans, [before]);
	const tick = { id: "p1", stepId: "s1", winId: "w3" };
	data = twice(c.tickStep, data, { ...tick, day: null });
	assert.equal(data.plans[0]?.steps[0]?.winId, null);
	assert.equal(data.wins.length, 0);
});

test("a plan that repeats only moves on once, and what was done stays behind", () => {
	let data = c.addPlan(empty, { ...plan, repeat: "week" });
	assert.equal(data.plans[0]?.steps[0]?.day, null);
	assert.equal(data.plans[0]?.steps[0]?.time, null);
	data = c.tickStep(data, { id: "p1", stepId: "s1", day: T, winId: "w1" });
	const [before] = data.plans;
	assert.ok(before);
	data = twice(c.finishPlan, data, { id: "p1", day: T, winId: "w2", next });
	assert.deepEqual(
		data.plans.map((p) => [p.id, p.repeat, p.doneUntil, p.steps[0]?.winId]),
		[
			["p1", null, null, "w1"],
			["p2", "week", T, null],
		],
	);
	// Undone the way the app does it.
	data = twice(c.removePlan, data, { id: "p2" });
	data = twice(c.removeWin, data, { id: "w2" });
	assert.deepEqual(twice(c.updatePlan, data, before).plans, [before]);
});

test("a plan's steps only count if they should, also when that's changed later", () => {
	let data = c.addPlan(empty, { ...plan, countSteps: false });
	const tick = { id: "p1", stepId: "s1", day: T, winId: "w1" };
	data = twice(c.tickStep, data, tick);
	assert.deepEqual([data.plans[0]?.steps[0]?.doneOn, data.wins], [T, []]);
	const done = { ...step, winId: "w1", doneOn: T };
	data = twice(c.updatePlan, data, { ...plan, steps: [done] });
	assert.deepEqual([data.wins[0]?.day, data.wins[0]?.text], [T, "Buy paint"]);
	const off = { ...plan, countSteps: false, steps: [done] };
	data = twice(c.updatePlan, data, off);
	assert.deepEqual([data.plans[0]?.steps[0]?.doneOn, data.wins], [T, []]);
});

test("what's unticked keeps its place, can be edited, and counts for nothing", () => {
	const win = (id: string, at: number) => ({
		id,
		areaId: null,
		day: T,
		text: id,
		note: null,
		minutes: null,
		loggedAt: new Date(at),
	});
	let data: c.Data = { ...empty, wins: [win("w1", 1), win("w2", 2)] };
	data = twice(c.tickWin, data, { id: "w1", done: false });
	data = twice(c.updateWin, data, {
		id: "w1",
		areaId: "a1",
		text: " New ",
		note: " Easy ",
		minutes: 30,
	});
	assert.deepEqual(data.wins, [win("w2", 2)]);
	data = twice(c.tickWin, data, { id: "w1", done: true });
	assert.deepEqual(data.wins, [
		{ ...win("w1", 1), areaId: "a1", text: "New", note: "Easy", minutes: 30 },
		win("w2", 2),
	]);
	data = twice(c.tickWin, data, { id: "w2", done: false });
	data = twice(c.removeWin, data, { id: "w2" });
	assert.deepEqual([data.wins.length, data.unticked.wins], [1, []]);
	const back = { id: "b1", areaId: null, day: T, text: "Up late", note: null };
	data = twice(c.addSetback, data, back);
	data = twice(c.tickSetback, data, { id: "b1", done: false });
	const edited = { id: "b1", areaId: null, text: "Up late", note: " TV " };
	data = twice(c.updateSetback, data, edited);
	data = twice(c.tickSetback, data, { id: "b1", done: true });
	assert.equal(data.setbacks[0]?.note, "TV");
});

test("a milestone is reached once, and opens again with its one-off", () => {
	let data = twice(c.addGoal, empty, goal);
	data = twice(c.reachMilestone, data, { id: "m1", day: T, winId: "w1" });
	assert.equal(data.goals[0]?.milestones[0]?.reachedOn, T);
	data = twice(c.removeWin, data, { id: "w1" });
	assert.equal(data.goals[0]?.milestones[0]?.reachedOn, null);
});

test("goals go in the order they're put in, and the rest come after", () => {
	let data = empty;
	for (const id of ["g1", "g2", "g3"]) data = c.addGoal(data, { ...goal, id });
	data = twice(c.orderGoals, data, { ids: ["g3", "gone", "g1"] });
	assert.deepEqual(
		data.goals.map((g) => g.id),
		["g3", "g1", "g2"],
	);
});

test("a habit's name is taken unless it's archived and of the same type", () => {
	const read = {
		id: "h1",
		name: "Read",
		areaId: null,
		kind: "keep" as const,
		target: 1,
		period: "day" as const,
		weight: 1,
		since: null,
	};
	let data = twice(c.addHabit, empty, read);
	const again = { name: " read", kind: "keep" };
	assert.ok(c.isHabitTaken(data, again));
	assert.ok(!c.isHabitTaken(data, { ...again, id: "h1" }));
	data = twice(c.mark, data, { id: "h1", day: T, count: 1 });
	data = twice(c.archiveHabit, data, { id: "h1" });
	assert.ok(!c.isHabitTaken(data, again));
	assert.ok(c.isHabitTaken(data, { ...again, kind: "stop" }));
	data = twice(c.addHabit, data, { ...read, id: "h2" });
	assert.deepEqual(
		data.habits.map((h) => [h.id, h.archived, h.entries]),
		[["h1", false, { [T]: 1 }]],
	);
});

test("ending a pause today counts today as the first day back", () => {
	const habit = { id: "h1", name: "Run", areaId: null, kind: "keep" as const };
	let data = c.addHabit(empty, {
		...habit,
		target: 1,
		period: "day",
		weight: 1,
		since: null,
	});
	const from = "2026-12-20";
	data = twice(c.pauseHabit, data, {
		id: "h1",
		pauseId: "x",
		from,
		until: null,
	});
	data = twice(c.resumeHabit, data, { id: "h1", today: T });
	assert.equal(data.habits[0]?.pauses[0]?.until, "2026-12-23");
});
