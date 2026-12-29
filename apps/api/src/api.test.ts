// Runs against the database in apps/api/.env (`bun db:up && bun db:migrate`) with throwaway accounts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, mock, test } from "node:test";
import { schema as s } from "@nzd/db";
import { addDays, dayIn, MAX_PICTURE, planDay } from "@nzd/db/rules";
import { eq, inArray, sql } from "drizzle-orm";
import express from "express";
import { io as connect, type ManagerOptions } from "socket.io-client";
import webpush from "web-push";
import { auth } from "./auth.ts";
import { db } from "./db.ts";
import { env } from "./env.ts";
import { startLive } from "./live.ts";
import { pictures, sweepPictures } from "./pictures.ts";
import { isPushEndpoint, remindZeroDays } from "./push.ts";
import { io } from "./trpc/announce.ts";
import { createCallerFactory } from "./trpc/init.ts";
import { appRouter } from "./trpc/router.ts";
import { sweepUnticked } from "./trpc/tracked.ts";

const run = Date.now().toString(36);
const names = { kal: `t_kal_${run}`, eve: `t_eve_${run}` };
const password = "correct-horse";
const today = dayIn("UTC");

const post = (path: string, body: object) =>
	auth.handler(
		new Request(`${process.env.BETTER_AUTH_URL}/api/auth${path}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		}),
	);
const caller = (id: string | null, on = db) =>
	createCallerFactory(appRouter)({
		db: on,
		session: id ? ({ user: { id } } as never) : null,
	});
type Caller = ReturnType<typeof caller>;
const ids: string[] = [];
const cookies: string[] = [];
let kal: Caller;
let eve: Caller;

const reading = {
	name: "Read",
	areaId: null,
	kind: "keep",
	target: 1,
	period: "day",
	weight: 1,
	since: null,
} as const;
const smoking = {
	name: "Smoking",
	areaId: null,
	kind: "stop",
	target: 0,
	period: "day",
	weight: 1,
	since: today,
} as const;
const habit = async (who: Caller, name: string) => {
	const found = (await who.tracked()).habits.find((h) => h.name === name);
	assert.ok(found, name);
	return found;
};

before(async () => {
	for (const username of Object.values(names)) {
		const res = await post("/sign-up/email", {
			username,
			password,
			email: "chosen@example.com", // ignored
		});
		assert.equal(res.status, 200, await res.clone().text());
		cookies.push(
			res.headers
				.getSetCookie()
				.map((c) => c.split(";")[0])
				.join("; "),
		);
		const { user } = (await res.json()) as {
			user: { id: string; email: string };
		};
		assert.equal(user.email, `${username}@users.nzd.invalid`);
		ids.push(user.id);
	}
	kal = caller(ids[0] ?? "");
	eve = caller(ids[1] ?? "");
});
after(async () => {
	await db.delete(s.user).where(inArray(s.user.username, Object.values(names)));
	await db.$client.end();
});

test("sign-up and sign-in", async () => {
	const signUp = (username: string | undefined, pass: string) =>
		post("/sign-up/email", { username, password: pass }).then((r) => r.status);
	assert.equal(await signUp(names.kal.toUpperCase(), password), 400); // taken
	assert.equal(await signUp("ab", password), 400);
	assert.equal(await signUp("has space", password), 400);
	assert.equal(await signUp(undefined, password), 400);
	assert.equal(await signUp(`t_new_${run}`, "short"), 400);
	const signIn = (username: string, pass: string) =>
		post("/sign-in/username", { username, password: pass }).then(
			(r) => r.status,
		);
	assert.equal(await signIn(names.kal, password), 200);
	assert.equal(await signIn(names.kal, "wrong-password"), 401);
	assert.equal(await signIn("nobody_here", password), 401);
});

test("signed-out callers are rejected", async () => {
	await assert.rejects(caller(null).tracked(), { code: "UNAUTHORIZED" });
	await assert.rejects(caller(null).habits.add(reading), {
		code: "UNAUTHORIZED",
	});
});

test("new accounts start with no areas", async () => {
	assert.deepEqual((await kal.tracked()).areas, []);
});

test("ticks are one a day, slips can be several", async () => {
	await kal.habits.add(reading);
	await kal.habits.add(smoking);
	const { id } = await habit(kal, "Read");
	await kal.habits.mark({ id, day: today, count: 1 });
	await kal.habits.mark({ id, day: today, count: 5 });
	assert.deepEqual((await habit(kal, "Read")).entries, { [today]: 1 });
	const slip = await habit(kal, "Smoking");
	await kal.habits.mark({ id: slip.id, day: today, count: 3 });
	assert.deepEqual((await habit(kal, "Smoking")).entries, { [today]: 3 });
	await kal.habits.mark({ id: slip.id, day: today, count: 0 });
	assert.deepEqual((await habit(kal, "Smoking")).entries, {});
});

test("several a day are counted, and a slip can carry a note", async () => {
	await kal.habits.add({ ...reading, name: "Drink water", target: 8 });
	const water = await habit(kal, "Drink water");
	await kal.habits.mark({ id: water.id, day: today, count: 5 });
	assert.deepEqual((await habit(kal, "Drink water")).entries, { [today]: 5 });
	const { period, since } = water;
	const heavier = { ...reading, name: "Water", target: 8, period, since };
	await kal.habits.update({
		id: water.id,
		habit: { ...heavier, weight: 3 },
	});
	assert.equal((await habit(kal, "Water")).weight, 3);
	await assert.rejects(
		kal.habits.update({ id: water.id, habit: { ...heavier, weight: 6 } }),
		{ code: "BAD_REQUEST" },
	);
	await kal.habits.archive({ id: water.id });

	const { id } = await habit(kal, "Smoking");
	const note = "Stressed after work";
	await assert.rejects(kal.habits.note({ id, day: today, note }), {
		code: "NOT_FOUND", // no slip that day
	});
	await kal.habits.mark({ id, day: today, count: 1 });
	await kal.habits.note({ id, day: today, note: ` ${note} ` });
	await kal.habits.mark({ id, day: today, count: 2 });
	assert.deepEqual((await habit(kal, "Smoking")).notes, { [today]: note });
	await kal.habits.mark({ id, day: today, count: 0 });
	assert.deepEqual((await habit(kal, "Smoking")).notes, {});
});

test("how long it took is optional, and stays until it's changed", async () => {
	const { id } = await habit(kal, "Read");
	const took = async () => (await habit(kal, "Read")).minutes;
	await kal.habits.mark({ id, day: today, count: 1 });
	assert.deepEqual(await took(), {});
	await kal.habits.note({ id, day: today, note: "", minutes: 45 });
	await kal.habits.note({ id, day: today, note: "Only this" });
	assert.deepEqual(await took(), { [today]: 45 });
	await assert.rejects(
		kal.habits.note({ id, day: today, note: "", minutes: 1441 }),
		{ code: "BAD_REQUEST" },
	);
	await kal.habits.note({ id, day: today, note: "", minutes: 0 });
	assert.deepEqual(await took(), {});

	const win = { id: randomUUID(), areaId: null, text: "Ran" };
	await kal.wins.add({ ...win, day: today, minutes: 30 });
	const saved = async () =>
		(await kal.tracked()).wins.find((w) => w.id === win.id)?.minutes;
	await kal.wins.update({ ...win, text: "Ran far" });
	assert.equal(await saved(), 30);
	await kal.wins.update({ ...win, minutes: 0 });
	assert.equal(await saved(), null);
	await kal.wins.remove({ id: win.id });
});

test("pausing and resuming", async () => {
	const { id } = await habit(kal, "Read");
	const pauses = async () =>
		(await habit(kal, "Read")).pauses.map(({ from, until }) => ({
			from,
			until,
		}));
	const from = addDays(today, -3);
	await kal.habits.pause({ id, from, until: null });
	await kal.habits.pause({ id, from: today, until: addDays(today, 7) });
	await kal.habits.resume({ id, today });
	assert.deepEqual(await pauses(), [{ from, until: addDays(today, -1) }]);
	const [saved] = (await habit(kal, "Read")).pauses;
	await kal.habits.removePause({ id, pauseId: saved?.id ?? "" });
	assert.deepEqual(await pauses(), []);
	const bad = { code: "BAD_REQUEST" };
	await assert.rejects(kal.habits.pause({ id, from: today, until: from }), bad);
	const smoke = await habit(kal, "Smoking");
	await assert.rejects(
		kal.habits.pause({ id: smoke.id, from: today, until: null }),
		bad,
	);
});

test("archiving keeps history, and the same name brings it back", async () => {
	const { id } = await habit(kal, "Read");
	await assert.rejects(kal.habits.add({ ...reading, name: " read " }), {
		code: "CONFLICT",
	});
	await kal.habits.update({ id, habit: { ...reading, weight: 4 } });
	await kal.habits.archive({ id });
	assert.equal((await habit(kal, "Read")).archived, true);
	await assert.rejects(kal.habits.add({ ...smoking, name: "Read" }), {
		code: "CONFLICT",
	});
	await kal.habits.add(reading);
	const back = await habit(kal, "Read");
	assert.equal(back.id, id);
	assert.equal(back.archived, false);
	assert.equal(back.weight, 4);
	assert.deepEqual(back.entries, { [today]: 1 });
});

test("deleting a habit takes everything logged for it", async () => {
	await kal.habits.add({ ...reading, name: "Mistake" });
	const { id } = await habit(kal, "Mistake");
	await kal.habits.mark({ id, day: today, count: 1 });
	await kal.habits.pause({ id, from: today, until: null });
	const { id: challenge } = await kal.challenges.create({
		name: `Mistake ${run}`,
		about: "",
		color: "green",
		kind: "keep",
		target: 1,
		period: "day",
		startsOn: today,
		endsOn: today,
		open: false,
		habitId: id,
		today,
	});
	await kal.challenges.post({ id: challenge, today, note: "x", pictures: [] });
	await assert.rejects(eve.habits.remove({ id }), { code: "NOT_FOUND" });
	await kal.habits.remove({ id });
	assert.ok(!(await kal.tracked()).habits.some((h) => h.id === id));
	assert.equal(await db.$count(s.habitEntry, eq(s.habitEntry.habitId, id)), 0);
	const left = await kal.challenges.get({ id: challenge, today });
	assert.deepEqual([left.habitId, left.posts], [null, []]);
	await kal.challenges.remove({ id: challenge });
	// The name is free again, for either type.
	await kal.habits.add({ ...smoking, name: "Mistake" });
	await kal.habits.remove({ id: (await habit(kal, "Mistake")).id });
});

test("a setback is kept with its note, and is only its owner's", async () => {
	const add = { areaId: null, day: today, text: "Up  until 3am", note: " " };
	await kal.setbacks.add(add);
	const [first] = (await kal.tracked()).setbacks;
	assert.ok(first);
	const { id, loggedAt: _, ...rest } = first;
	assert.deepEqual(rest, {
		...add,
		text: "Up until 3am",
		note: null,
		minutes: null,
	});
	await eve.setbacks.remove({ id });
	assert.equal((await kal.tracked()).setbacks.length, 1);
	await kal.setbacks.remove({ id });
	assert.equal((await kal.tracked()).setbacks.length, 0);
	await assert.rejects(kal.setbacks.add({ ...add, text: " " }), {
		code: "BAD_REQUEST",
	});
});

test("what's unticked counts for nothing, and is gone after a day", async () => {
	const no = { code: "NOT_FOUND" };
	const [win, back] = [randomUUID(), randomUUID()];
	const add = { areaId: null, day: today, text: "Ran" };
	await kal.wins.add({ id: win, ...add });
	await kal.setbacks.add({ id: back, ...add, note: null });
	for (const [mine, theirs, id, list] of [
		[kal.wins, eve.wins, win, "wins"],
		[kal.setbacks, eve.setbacks, back, "setbacks"],
	] as const) {
		const has = async () => {
			const data = await kal.tracked();
			return [data[list], data.unticked[list]].map(
				(all) => all.find((one) => one.id === id)?.text,
			);
		};
		const edit = { id, areaId: null, text: "Ran  far", note: null };
		await assert.rejects(theirs.tick({ id, done: false }), no);
		await assert.rejects(theirs.update(edit), no);
		await mine.tick({ id, done: false });
		await mine.update(edit);
		assert.deepEqual(await has(), [undefined, "Ran far"]);
		await mine.tick({ id, done: true });
		assert.deepEqual(await has(), ["Ran far", undefined]);
		await mine.tick({ id, done: false });
	}
	await db
		.update(s.win)
		.set({ untickedAt: new Date(Date.now() - 25 * 60 * 60_000) })
		.where(eq(s.win.id, win));
	const { unticked } = await kal.tracked();
	assert.deepEqual([unticked.wins, unticked.setbacks.length], [[], 1]);
	await sweepUnticked(db);
	await assert.rejects(kal.wins.tick({ id: win, done: true }), no);
	await kal.setbacks.tick({ id: back, done: true }); // not swept yet
	await kal.setbacks.remove({ id: back });
});

test("removing an area keeps what was in it", async () => {
	await kal.areas.add({ name: "Work", color: "blue" });
	await kal.areas.add({ name: "Music", color: "pink" });
	const areaId = (await kal.tracked()).areas.find(
		(a) => a.name === "Music",
	)?.id;
	assert.ok(areaId);
	await kal.wins.add({ areaId, day: today, text: "Learned a  chord" });
	await kal.areas.update({ id: areaId, name: "Piano", color: "#1b2c3d" });
	assert.deepEqual(
		(await kal.tracked()).areas.find((a) => a.id === areaId),
		{ id: areaId, name: "Piano", color: "#1b2c3d" },
	);
	await assert.rejects(
		kal.areas.update({ id: areaId, name: "Piano", color: "red; x" }),
		{ code: "BAD_REQUEST" },
	);
	await kal.areas.remove({ id: areaId });
	const { wins } = await kal.tracked();
	assert.equal(wins[0]?.text, "Learned a chord");
	assert.equal(wins[0]?.areaId, null);
	await assert.rejects(kal.areas.add({ name: "work", color: "green" }), {
		code: "CONFLICT",
	});
});

test("a plan counts for nothing until it's done, then it's a one-off", async () => {
	const areaId = (await kal.tracked()).areas[0]?.id ?? "";
	const before = (await kal.tracked()).wins.length;
	const once = { repeat: null, doneUntil: null };
	const plan = {
		...once,
		areaId,
		day: addDays(today, 3),
		text: "Book the  gym",
	};
	await kal.plans.add(plan);
	await kal.plans.add({
		...once,
		areaId: null,
		day: today,
		text: "Call mum",
	});
	const { plans, wins } = await kal.tracked();
	assert.deepEqual(
		plans.map((p) => p.text),
		["Call mum", "Book the gym"],
	);
	assert.equal(wins.length, before);

	const id = plans[1]?.id ?? "";
	const no = { code: "NOT_FOUND" };
	await assert.rejects(eve.plans.add(plan), no);
	await assert.rejects(eve.plans.update({ id, ...plan, areaId: null }), no);
	await assert.rejects(eve.plans.done({ id, day: today }), no);
	await eve.plans.remove({ id });
	assert.equal((await kal.tracked()).plans.length, 2);

	await kal.plans.update({ id, ...plan, day: today, text: "Join the gym" });
	const winId = await kal.plans.done({ id, day: today });
	await assert.rejects(kal.plans.done({ id, day: today }), no); // only once
	const after = await kal.tracked();
	const { loggedAt, ...win } = after.wins.find((w) => w.id === winId) ?? {};
	assert.deepEqual(win, {
		id: winId,
		areaId,
		day: today,
		text: "Join the gym",
		note: null,
		minutes: null,
	});
	assert.ok(loggedAt && Math.abs(Date.now() - loggedAt.getTime()) < 60_000);
	// It's kept, and opens again if the one-off goes.
	assert.equal(after.plans.find((p) => p.id === id)?.winId, winId);
	await kal.wins.remove({ id: winId });
	assert.equal(
		(await kal.tracked()).plans.find((p) => p.id === id)?.winId,
		null,
	);
	for (const { id } of plans) await kal.plans.remove({ id });
	assert.deepEqual((await kal.tracked()).plans, []);

	// One that repeats moves on to its next time, as a plan of its own.
	await kal.plans.add({ ...plan, repeat: "week" }); // in 3 days, then every week
	const [weekly] = (await kal.tracked()).plans;
	assert.ok(weekly);
	const early = await kal.plans.done({ id: weekly.id, day: today });
	const both = (await kal.tracked()).plans;
	const moved = both.find((p) => p.repeat);
	assert.ok(both.length === 2 && moved);
	assert.equal(planDay(moved, today), addDays(today, 10));
	assert.equal(both.find((p) => p !== moved)?.winId, early);
	await kal.wins.remove({ id: early });
	for (const { id } of both) await kal.plans.remove({ id });
});

test("a plan's steps are ticked on their own, and each one is a one-off", async () => {
	const no = { code: "NOT_FOUND" };
	const [id, buy, paint] = [randomUUID(), randomUUID(), randomUUID()];
	const plan = {
		id,
		areaId: null,
		day: addDays(today, 5),
		text: "Do up the room",
		repeat: null,
		doneUntil: null,
		steps: [
			{
				id: buy,
				text: "Buy  paint",
				day: today,
				time: "14:30",
				winId: null,
			},
			// A time needs a day.
			{ id: paint, text: "Paint", day: null, time: "09:00", winId: null },
		],
	};
	const get = async () => (await kal.tracked()).plans.find((p) => p.id === id);
	await kal.plans.add(plan);
	await kal.plans.add(plan); // tried again after the answer got lost
	const undone = { winId: null, doneOn: null };
	assert.deepEqual((await get())?.steps, [
		{ ...undone, id: buy, text: "Buy paint", day: today, time: "14:30" },
		{ ...undone, id: paint, text: "Paint", day: null, time: null },
	]);

	const winId = randomUUID();
	const tick = { id, stepId: buy, day: today, winId };
	await assert.rejects(eve.plans.tick(tick), no);
	assert.equal(await kal.plans.tick(tick), winId);
	await assert.rejects(kal.plans.tick({ ...tick, winId: undefined }), no); // only once
	assert.equal((await get())?.steps[0]?.doneOn, today);

	// Edited: what's ticked stays ticked, and nobody else's one-off or step can be used.
	const [ticked, open] = (await get())?.steps ?? [];
	assert.ok(ticked && open);
	await kal.plans.update({ ...plan, steps: [open, ticked] });
	assert.deepEqual(
		(await get())?.steps.map((step) => [step.id, step.winId]),
		[
			[paint, null],
			[buy, winId],
		],
	);
	const eves = { ...plan, id: randomUUID() };
	await assert.rejects(eve.plans.add(eves), no);
	await eve.plans.add({
		...eves,
		steps: [{ id: randomUUID(), text: "x", day: null, winId }],
	});
	assert.equal((await eve.tracked()).plans[0]?.steps[0]?.winId, null);
	await eve.plans.remove({ id: eves.id });
	const taken = { id: randomUUID(), text: "x", day: null, winId };
	await assert.rejects(
		eve.plans.add({ ...eves, steps: [{ ...taken, doneOn: today }] }),
		no,
	);

	// Finished, then undone: the steps come back as they were.
	const before = await get();
	assert.ok(before);
	const done = await kal.plans.done({ id, day: today });
	assert.deepEqual(await get(), { ...before, winId: done });
	await kal.wins.remove({ id: done });
	assert.deepEqual(await get(), before);
	await kal.wins.remove({ id: winId });
	assert.equal((await get())?.steps[1]?.doneOn, null); // open again

	// Not counted: it's done, but only the whole plan is a one-off.
	const wins = async () => (await kal.tracked()).wins.length;
	const start = await wins();
	const quiet = { ...plan, countSteps: false };
	await kal.plans.update(quiet);
	assert.equal(await kal.plans.tick({ id, stepId: buy, day: today }), null);
	assert.equal((await get())?.steps[0]?.doneOn, today);
	assert.equal(await wins(), start);
	// Counted after all, then not again, then opened.
	const kept = { ...plan.steps[0], id: buy, text: "Buy", day: null, winId };
	const steps = [{ ...kept, doneOn: today }];
	await kal.plans.update({ ...plan, countSteps: true, steps });
	assert.equal((await get())?.steps[0]?.winId, winId);
	assert.equal(await wins(), start + 1);
	await kal.plans.update({ ...quiet, steps });
	assert.equal((await get())?.steps[0]?.doneOn, today);
	assert.equal(await wins(), start);
	await kal.plans.tick({ id, stepId: buy, day: null });
	assert.equal((await get())?.steps[0]?.doneOn, null);

	// One that repeats starts them over, and they have no days of their own.
	await kal.plans.update({
		...plan,
		day: today,
		repeat: "day",
		countSteps: true,
	});
	assert.equal((await get())?.steps[0]?.day, null);
	const first = await kal.plans.tick({ id, stepId: buy, day: today });
	const next = { id: randomUUID(), stepIds: [randomUUID(), randomUUID()] };
	const daily = await get();
	assert.ok(daily);
	const undo = await kal.plans.done({ id, day: today, next });
	await kal.plans.remove({ id: next.id });
	await kal.wins.remove({ id: undo });
	await kal.plans.update(daily);
	assert.deepEqual(await get(), daily);
	const all = await kal.plans.done({ id, day: today, next });
	assert.equal((await get())?.steps[0]?.winId, first);
	const again = (await kal.tracked()).plans.find((p) => p.id === next.id);
	assert.deepEqual(
		again?.steps.map((step) => [step.id, step.doneOn]),
		next.stepIds.map((stepId) => [stepId, null]),
	);
	for (const one of [id, next.id]) await kal.plans.remove({ id: one });
	for (const one of [first, all]) if (one) await kal.wins.remove({ id: one });
});

test("a goal is reached a milestone at a time, and each one is a one-off", async () => {
	const no = { code: "NOT_FOUND" };
	await kal.areas.add({ name: "Running", color: "green" });
	const inArea = (await kal.tracked()).areas.find((a) => a.name === "Running");
	const areaId = inArea?.id ?? "";
	const goal = { name: null, start: "Can't  run", aimFor: addDays(today, 90) };
	const wanted = {
		...goal,
		areaId,
		startedOn: today,
		milestones: ["Run 1 km", "Run 5 km", "Run a 10K"].map((text) => ({ text })),
	};
	const before = (await kal.tracked()).wins.length;
	await assert.rejects(eve.goals.add(wanted), no);
	await assert.rejects(kal.goals.add({ ...wanted, milestones: [] }), {
		code: "BAD_REQUEST",
	});
	await kal.goals.add(wanted);
	const get = async () => {
		const [found] = (await kal.tracked()).goals;
		assert.ok(found);
		return found;
	};
	const { id, start, milestones } = await get();
	assert.equal(start, "Can't run");
	assert.deepEqual(
		milestones.map((m) => m.text),
		wanted.milestones.map((m) => m.text),
	);
	assert.equal((await kal.tracked()).wins.length, before); // counts for nothing yet

	const [first, second, last] = milestones.map((m) => m.id);
	assert.ok(first && second && last);
	const yesterday = addDays(today, -1);
	const winId = await kal.goals.reach({ id: first, day: yesterday });
	await assert.rejects(kal.goals.reach({ id: first, day: today }), no); // only once
	const { loggedAt: _, ...win } =
		(await kal.tracked()).wins.find((w) => w.id === winId) ?? {};
	assert.deepEqual(win, {
		note: null,
		minutes: null,
		id: winId,
		areaId,
		day: yesterday,
		text: "Run 1 km",
	});
	assert.equal((await get()).milestones[0]?.reachedOn, yesterday);
	await kal.wins.remove({ id: winId });
	assert.equal((await get()).milestones[0]?.winId, null); // open again
	const again = await kal.goals.reach({ id: first, day: today });

	// Nobody else can see it or change it.
	const mine = await kal.tracked();
	const edited = { ...goal, id, milestones: [{ id: last, text: "x" }] };
	await assert.rejects(eve.goals.update(edited), no);
	await assert.rejects(eve.goals.reach({ id: second, day: today }), no);
	await eve.goals.remove({ id });
	assert.deepEqual((await eve.tracked()).goals, []);
	await kal.shares.setLink({ what: { areaId }, on: true });
	const { link } = await kal.shares.get({ areaId });
	const seen = JSON.stringify(
		await caller(null).shares.view({ id: link ?? "" }),
	);
	assert.ok(seen.includes("Run 1 km")); // it's a one-off now
	for (const secret of ["Run 5 km", "Run a 10K", "Can't run"])
		assert.ok(!seen.includes(secret), secret);
	// Someone else's milestone can't be moved into your own goal.
	await eve.goals.add({ ...wanted, areaId: null });
	const [eves] = (await eve.tracked()).goals;
	assert.ok(eves);
	await assert.rejects(eve.goals.update({ ...edited, id: eves.id }), no);
	await eve.goals.remove({ id: eves.id });
	assert.deepEqual(await kal.tracked(), mine);

	// One is taken out, one put in, and what was reached stays reached.
	await kal.goals.update({
		...goal,
		id,
		aimFor: null,
		milestones: [
			{ id: first, text: "Run 1 km" },
			{ text: "Run 8 km" },
			{ id: last, text: "Run 10 km" },
		],
	});
	const after = await get();
	assert.equal(after.aimFor, null);
	assert.deepEqual(
		after.milestones.map((m) => [m.text, m.winId]),
		[
			["Run 1 km", again],
			["Run 8 km", null],
			["Run 10 km", null],
		],
	);

	// Made open-ended, it can have any number of milestones. With a finish line it needs that one.
	const all = after.milestones.map(({ id, text }) => ({ id, text }));
	const open = { ...goal, id, name: "Keep running", milestones: all };
	await kal.goals.update(open);
	assert.equal((await get()).name, "Keep running");
	assert.equal((await get()).milestones[0]?.winId, again);
	await assert.rejects(
		kal.goals.update({ ...open, name: null, milestones: [] }),
		{ code: "BAD_REQUEST" },
	);
	await eve.goals.add({
		...wanted,
		areaId: null,
		name: "Learn piano",
		milestones: [],
	});
	const [piano] = (await eve.tracked()).goals;
	assert.deepEqual([piano?.name, piano?.milestones], ["Learn piano", []]);
	await eve.goals.remove({ id: piano?.id ?? "" });

	// It outlives its area, and what was reached outlives it.
	await kal.areas.remove({ id: areaId });
	assert.equal((await get()).areaId, null);
	await kal.goals.remove({ id });
	const { goals, wins } = await kal.tracked();
	assert.deepEqual(goals, []);
	assert.ok(wins.some((w) => w.id === again));
	await kal.wins.remove({ id: again });
});

test("goals stay in the order they're put in, and new ones go last", async () => {
	const add = (name: string) =>
		eve.goals.add({
			name,
			areaId: null,
			start: "Here",
			startedOn: today,
			aimFor: null,
			milestones: [],
		});
	const get = async () => (await eve.tracked()).goals;
	const order = async () => (await get()).map((g) => g.name);
	for (const name of ["A", "B", "C"]) await add(name);
	assert.deepEqual(await order(), ["A", "B", "C"]);
	const ids = (await get()).map((g) => g.id);
	await eve.goals.order({ ids: ids.toReversed() });
	await add("D");
	assert.deepEqual(await order(), ["C", "B", "A", "D"]);
	await kal.goals.order({ ids }); // they aren't theirs, so nothing moves
	assert.deepEqual(await order(), ["C", "B", "A", "D"]);
	for (const { id } of await get()) await eve.goals.remove({ id });
});

test("nobody can reach someone else's data", async () => {
	const mine = await kal.tracked();
	const { id } = await habit(kal, "Read");
	const areaId = mine.areas[0]?.id ?? "";
	const no = { code: "NOT_FOUND" };
	await assert.rejects(eve.habits.mark({ id, day: today, count: 0 }), no);
	await assert.rejects(eve.habits.archive({ id }), no);
	await assert.rejects(eve.habits.note({ id, day: today, note: "x" }), no);
	await assert.rejects(eve.habits.pause({ id, from: today, until: null }), no);
	await assert.rejects(eve.habits.resume({ id, today }), no);
	await assert.rejects(eve.habits.removePause({ id, pauseId: id }), no);
	await assert.rejects(eve.habits.update({ id, habit: reading }), no);
	await assert.rejects(eve.habits.add({ ...reading, areaId }), no);
	await assert.rejects(eve.wins.add({ areaId, day: today, text: "x" }), no);
	await assert.rejects(
		eve.setbacks.add({ areaId, day: today, text: "x", note: null }),
		no,
	);
	await assert.rejects(
		eve.areas.update({ id: areaId, name: "x", color: "pink" }),
		no,
	);
	await eve.areas.remove({ id: areaId });
	await eve.wins.remove({ id: mine.wins[0]?.id ?? "" });
	assert.deepEqual(await kal.tracked(), mine);
	assert.deepEqual((await eve.tracked()).habits, []);
});

test("sharing shows one thing, to the right people, without slip notes", async () => {
	const no = { code: "NOT_FOUND" };
	const nobody = caller(null);
	const { id: habitId } = await habit(kal, "Smoking");
	const what = { habitId };
	await kal.habits.mark({ id: habitId, day: today, count: 1 });
	await kal.habits.note({
		id: habitId,
		day: today,
		note: "Secret",
		minutes: 77,
	});

	await assert.rejects(eve.shares.get(what), no);
	await assert.rejects(eve.shares.setLink({ what, on: true }), no);
	await assert.rejects(eve.shares.addPerson({ what, username: "x" }), no);
	await assert.rejects(kal.shares.addPerson({ what, username: "no_one" }), no);
	await assert.rejects(kal.shares.addPerson({ what, username: names.kal }), {
		code: "BAD_REQUEST",
	});
	assert.deepEqual(await kal.shares.get(what), { link: null, people: [] });

	// By name.
	await kal.shares.addPerson({ what, username: `@${names.eve.toUpperCase()}` });
	const [shared] = (await eve.shares.list()).withMe;
	assert.equal(shared?.name, "Smoking");
	const id = shared?.id ?? "";
	const seen = await eve.shares.view({ id });
	assert.deepEqual(
		seen.data.habits.map((h) => h.name),
		["Smoking"],
	);
	assert.deepEqual(seen.data.habits[0]?.entries, { [today]: 1 });
	assert.deepEqual([seen.data.areas, seen.data.wins], [[], []]);
	assert.ok(!JSON.stringify(seen).includes("Secret"));
	assert.deepEqual(seen.data.habits[0]?.minutes, {});
	await assert.rejects(nobody.shares.view({ id }), no);
	await assert.rejects(
		eve.habits.mark({ id: habitId, day: today, count: 0 }),
		no,
	);

	// By link. Turning it off kills it, and the next one is different.
	await kal.shares.setLink({ what, on: true });
	const { link, people } = await kal.shares.get(what);
	assert.ok(link);
	assert.deepEqual(people, [names.eve]);
	const open = await nobody.shares.view({ id: link });
	assert.ok(!JSON.stringify(open).includes("Secret"));
	assert.equal(open.id, null);
	await assert.rejects(nobody.shares.view({ id }), no); // the id is still not the link
	await kal.shares.setLink({ what, on: false });
	await assert.rejects(nobody.shares.view({ id: link }), no);
	await kal.shares.setLink({ what, on: true });
	assert.notEqual((await kal.shares.get(what)).link, link);

	await kal.shares.setLink({ what, on: false });
	await kal.shares.removePerson({ what, username: names.eve });
	await assert.rejects(eve.shares.view({ id }), no);
	assert.deepEqual((await kal.shares.list()).mine, []);

	// An area brings its own habits and one-offs, and nothing from anywhere else.
	const areaId = (await kal.tracked()).areas[0]?.id ?? "";
	await kal.wins.add({
		areaId,
		day: today,
		text: "In the area",
		note: "Private",
		minutes: 77,
	});
	await kal.setbacks.add({ areaId, day: today, text: "Hidden", note: "Why" });
	await kal.habits.add({ ...reading, name: "Inbox", areaId });
	await kal.shares.addPerson({ what: { areaId }, username: names.eve });
	const area = (await eve.shares.list()).withMe[0]?.id ?? "";
	const { data } = await eve.shares.view({ id: area });
	assert.deepEqual(
		[data.areas.length, data.habits.map((h) => h.name)],
		[1, ["Inbox"]],
	);
	assert.deepEqual(
		data.wins.map((w) => w.text),
		["In the area"],
	);
	assert.ok(!JSON.stringify(data).includes("loggedAt"));
	assert.ok(!JSON.stringify(data).includes("Private"));
	assert.ok(!JSON.stringify(data).includes('"minutes":77'));
	assert.ok(!JSON.stringify(data).includes("Hidden"));
	await eve.shares.leave({ id: area });
	await assert.rejects(eve.shares.view({ id: area }), no);
});

test("challenges: who can see one, join it, and what it shows", async () => {
	const no = { code: "NOT_FOUND" };
	const bad = { code: "BAD_REQUEST" };
	const nobody = caller(null);
	const week = {
		name: `Walk ${run}`,
		about: "",
		color: "green",
		kind: "keep",
		target: 1,
		period: "day",
		startsOn: addDays(today, -2),
		endsOn: addDays(today, 4),
		open: false,
		habitId: null,
		today,
	} as const;
	for (const change of [
		{ endsOn: addDays(today, -3) },
		{ endsOn: addDays(today, 400) },
		{ target: 0 },
		{ kind: "stop" as const },
	])
		await assert.rejects(kal.challenges.create({ ...week, ...change }), bad);

	const { id } = await kal.challenges.create(week);
	const at = { id, today };
	const join = { ...at, habitId: null };
	// Whoever starts one is in it, with a new habit unless they pick one.
	const own = await habit(kal, week.name);
	assert.equal((await kal.challenges.get(at)).habitId, own.id);
	await assert.rejects(nobody.challenges.get(at), no);
	await assert.rejects(eve.challenges.get(at), no);
	await assert.rejects(eve.challenges.join(join), no);
	await assert.rejects(eve.challenges.remove({ id }), no);
	await assert.rejects(eve.challenges.invite({ id, username: names.eve }), no);
	const listed = async (who: Caller) =>
		(await who.challenges.list({ today })).find((c) => c.id === id);
	assert.equal(await listed(eve), undefined);

	// Invited: a new habit is made for it.
	await kal.challenges.invite({ id, username: names.eve });
	const asked = await listed(eve);
	assert.deepEqual([asked?.invited, asked?.joined], [true, false]);
	assert.deepEqual((await kal.challenges.get(at)).invited, [names.eve]);
	await eve.challenges.join(join);
	const walk = await habit(eve, week.name);
	await eve.habits.mark({ id: walk.id, day: today, count: 1 });
	await eve.habits.mark({ id: walk.id, day: addDays(today, -1), count: 1 });
	await eve.habits.mark({ id: walk.id, day: addDays(today, -9), count: 1 });
	await assert.rejects(eve.challenges.remove({ id }), no);

	// With a habit they already had: theirs, of the same type.
	const read = await habit(kal, "Read");
	const smoke = await habit(kal, "Smoking");
	const before = (await kal.challenges.list({ today })).length;
	await assert.rejects(
		kal.challenges.create({ ...week, habitId: smoke.id }),
		bad,
	);
	await assert.rejects(kal.challenges.create(week), { code: "CONFLICT" });
	// Nothing's left of one that couldn't be joined.
	assert.equal((await kal.challenges.list({ today })).length, before);
	await kal.challenges.leave({ id });
	await assert.rejects(kal.challenges.join({ ...at, habitId: walk.id }), no);
	await assert.rejects(kal.challenges.join({ ...at, habitId: smoke.id }), bad);
	await kal.challenges.join({ ...at, habitId: read.id });

	const board = await kal.challenges.get(at);
	assert.equal(board.total, 7);
	assert.deepEqual(
		board.members.map((m) => [m.username, m.isMe, m.days]),
		[
			[names.eve, false, [addDays(today, -1), today]],
			[names.kal, true, [today]],
		],
	);
	assert.deepEqual(board.invited, []);
	assert.deepEqual((await eve.challenges.get(at)).invited, []);
	assert.equal((await listed(kal))?.people, 2);
	// Each is only told their own habit.
	assert.deepEqual(
		[board.habitId, (await listed(kal))?.habitId, (await listed(eve))?.habitId],
		[read.id, read.id, walk.id],
	);

	// Tracked with another habit: the score is that one's.
	await assert.rejects(
		kal.challenges.trackWith({ ...at, habitId: walk.id }),
		no,
	);
	await assert.rejects(
		kal.challenges.trackWith({ ...at, habitId: smoke.id }),
		bad,
	);
	await kal.challenges.trackWith({ ...at, habitId: own.id });
	const scored = await kal.challenges.get(at);
	assert.equal(scored.habitId, own.id);
	assert.deepEqual(scored.members.find((m) => m.isMe)?.days, []);
	await kal.challenges.trackWith({ ...at, habitId: read.id });

	// Notes and pictures: from people in it, for whoever can see it.
	const server = express().use("/", pictures).listen(0);
	const { port } = server.address() as { port: number };
	const http = `http://localhost:${port}/`;
	const send = (cookie = "", body = "\xff\xd8\xff\xe0", type = "image/jpeg") =>
		fetch(http, {
			method: "POST",
			headers: { cookie, "content-type": type },
			body: Buffer.from(body, "latin1"),
		});
	const upload = async (cookie?: string) => {
		const res = await send(cookie);
		assert.equal(res.status, 201);
		return ((await res.json()) as { id: string }).id;
	};
	const see = async (picture: string, cookie = "") =>
		(await fetch(http + picture, { headers: { cookie } })).status;
	const [kalCookie, eveCookie] = cookies;
	assert.equal((await send()).status, 401);
	assert.equal((await send(eveCookie, "<svg>")).status, 415);
	assert.equal((await send(eveCookie, "<svg>", "image/svg+xml")).status, 415);
	assert.equal(
		(await send(eveCookie, "\xff".repeat(MAX_PICTURE + 1))).status,
		413,
	);
	const shot = await upload(eveCookie);
	assert.equal(await see(shot, eveCookie), 404); // not shared yet
	const post = { ...at, note: "", pictures: [] as string[] };
	for (const wrong of [
		{ note: " " },
		{ note: "x", today: addDays(today, -3) },
		{ pictures: [await upload(kalCookie)] },
	])
		await assert.rejects(eve.challenges.post({ ...post, ...wrong }), bad);
	await eve.challenges.post({ ...post, note: " Ten minutes " });
	await eve.challenges.post({ ...post, pictures: [shot] });
	await assert.rejects(eve.challenges.post({ ...post, pictures: [shot] }), bad);
	const { posts } = await kal.challenges.get(at);
	assert.deepEqual(
		posts.map((p) => [p.username, p.isMe, p.day, p.note, p.pictures]),
		[
			[names.eve, false, today, "", [shot]],
			[names.eve, false, today, "Ten minutes", []],
		],
	);
	assert.equal(await see(shot, kalCookie), 200);
	assert.equal(await see(shot), 404);
	assert.equal(await see("nonsense", kalCookie), 404);
	// Whoever made the challenge can take one down, and so can its author.
	await kal.challenges.removePost({ id: posts[1]?.id ?? "" });
	await kal.challenges.post({ ...post, note: "Mine" });
	const mine = (await kal.challenges.get(at)).posts.find((p) => p.isMe);
	await assert.rejects(eve.challenges.removePost({ id: mine?.id ?? "" }), no);

	// Taken out: they can't see it, and keep their habit. What they posted goes.
	await kal.challenges.removePerson({ id, username: names.eve });
	await assert.rejects(eve.challenges.get(at), no);
	assert.equal(await see(shot, kalCookie), 404);
	// Its file goes a day later.
	await db
		.update(s.picture)
		.set({ createdAt: sql`now() - interval '2 days'` })
		.where(inArray(s.picture.userId, ids));
	await sweepPictures(db);
	assert.equal(await db.$count(s.picture, eq(s.picture.id, shot)), 0);
	server.close();
	assert.equal((await habit(eve, week.name)).archived, false);
	await eve.habits.mark({ id: walk.id, day: today, count: 0 });

	const open = await kal.challenges.create({
		...week,
		open: true,
		habitId: read.id,
	});
	assert.equal(
		(await kal.challenges.get({ id: open.id, today })).habitId,
		read.id,
	);
	const seen = await nobody.challenges.get({ id: open.id, today });
	assert.equal(seen.creator, names.kal);
	assert.equal(seen.habitId, null);
	const over = await kal.challenges.create({
		...week,
		open: true,
		habitId: read.id,
		endsOn: addDays(today, -1),
	});
	await assert.rejects(
		eve.challenges.join({ id: over.id, today, habitId: null }),
		bad,
	);
	await assert.rejects(
		kal.challenges.trackWith({ id: over.id, today, habitId: own.id }),
		bad,
	);
	for (const gone of [id, open.id, over.id])
		await kal.challenges.remove({ id: gone });
	await assert.rejects(kal.challenges.get(at), no);
	assert.equal((await habit(kal, "Read")).entries[today], 1);
});

test("bad schedules and days are refused", async () => {
	const bad = { code: "BAD_REQUEST" };
	const { id } = await habit(kal, "Read");
	const add = (change: object) =>
		kal.habits.add({ ...reading, name: "Gym", ...change });
	await assert.rejects(add({ target: 0 }), bad);
	await assert.rejects(add({ period: "week", target: 8 }), bad);
	await assert.rejects(add({ period: "day", target: 100 }), bad);
	await assert.rejects(add({ kind: "stop", target: 0, since: null }), bad);
	await assert.rejects(
		add({ kind: "stop", period: "week", target: 0, since: today }),
		bad,
	);
	await assert.rejects(kal.habits.update({ id, habit: smoking }), bad);
	for (const day of [addDays(today, 2), "1999-12-31", "2026-02-30", "nope"])
		await assert.rejects(kal.habits.mark({ id, day, count: 1 }), bad);
	await assert.rejects(
		kal.wins.add({ areaId: null, day: today, text: "   " }),
		bad,
	);
});

test("only real push services are accepted", () => {
	for (const url of [
		"https://fcm.googleapis.com/fcm/send/abc",
		"https://updates.push.services.mozilla.com/wpush/v2/abc",
		"https://web.push.apple.com/abc",
		"https://wns2-by3p.notify.windows.com/w/?token=abc",
	])
		assert.ok(isPushEndpoint(url), url);
	for (const url of [
		"http://fcm.googleapis.com/x",
		"https://localhost/x",
		"https://169.254.169.254/latest",
		"https://fcm.googleapis.com.evil.test/x",
		"https://evilgoogleapis.com/x",
		"https://fcm.googleapis.com:8443/x",
		"nope",
	])
		assert.ok(!isPushEndpoint(url), url);
});

test("the reminder goes out once, and only on a zero day", async () => {
	const [kalId = "", eveId = ""] = ids;
	const device = (name: string) => ({
		endpoint: `https://fcm.googleapis.com/fcm/send/${name}_${run}`,
		p256dh: "key",
		auth: "auth",
	});
	const at = { time: "00:00", timeZone: "UTC" };
	const on = { reminder: true, challenges: true };
	const done = new Error("roll back");
	// Rolled back at the end, so nobody else's reminder in this database is touched.
	const work = db.transaction(async (tx) => {
		const inTx = (id: string) => caller(id, tx as never);
		const [k, e] = [inTx(kalId), inTx(eveId)];
		await tx.delete(s.reminder);
		await k.reminders.turnOn({ ...at, device: device("kal") });
		await e.reminders.turnOn({ ...at, device: device("eve") });

		let said = "";
		const remind = async () => {
			const reached: string[] = [];
			await remindZeroDays(tx as never, async (to, message) => {
				reached.push(to.userId);
				said = message.body;
			});
			return reached;
		};
		const change = (values: object) => tx.update(s.reminder).set(values);
		const yesterday = { lastSent: addDays(today, -1) };

		// The time had already passed when it was turned on, so today is left alone.
		assert.deepEqual(await remind(), []);
		await change(yesterday);
		assert.deepEqual(await remind(), [eveId]); // Kal has done something today
		assert.deepEqual(await remind(), []); // once a day

		// A slip is not something done.
		await e.habits.add(smoking);
		const { id } = await habit(e, "Smoking");
		await e.habits.mark({ id, day: today, count: 1 });
		await change(yesterday);
		assert.deepEqual(await remind(), [eveId]);

		// It names something planned, but not for a day that's still to come.
		assert.ok(!said.includes("planned"));
		const plan = { areaId: null, text: "Run", repeat: null, doneUntil: null };
		await e.plans.add({ ...plan, day: addDays(today, -2) });
		await e.plans.add({ ...plan, day: addDays(today, 1), text: "Later" });
		await change(yesterday);
		assert.deepEqual(await remind(), [eveId]);
		assert.match(said, /“Run”/);

		await change({ ...yesterday, time: "23:59:59.999" });
		assert.deepEqual(await remind(), []); // not yet

		// A shared device follows whoever turned it on last.
		await k.reminders.turnOn({ ...at, device: device("eve") });
		assert.equal((await e.reminders.get()).devices.length, 0);
		// News of challenges stays when the reminder goes, and a device with neither isn't kept.
		await k.reminders.challengesOff({ endpoint: device("eve").endpoint });
		await k.reminders.turnOff();
		const off = await k.reminders.get();
		assert.deepEqual(
			[off.time, off.devices],
			[null, [{ ...on, endpoint: device("kal").endpoint, reminder: false }]],
		);
		// A device that's handed on doesn't bring the reminder along.
		await k.reminders.turnOn({ ...at, device: device("kal") });
		await e.reminders.challengesOn({ device: device("kal") });
		assert.deepEqual((await e.reminders.get()).devices, [
			{ endpoint: device("kal").endpoint, reminder: false, challenges: true },
		]);
		throw done;
	});
	await assert.rejects(work, done);

	const bad = { code: "BAD_REQUEST" };
	await assert.rejects(eve.reminders.moveTo({ timeZone: "Mars/Base" }), bad);
	const local = { ...device("x"), endpoint: "https://localhost:4200/" };
	await assert.rejects(eve.reminders.turnOn({ ...at, device: local }), bad);
});

test("people hear what happens in their challenges, unless they mute it", async () => {
	let heard: string[] = [];
	const send = mock.method(
		webpush,
		"sendNotification",
		async ({ endpoint }: { endpoint: string }, payload: string) => {
			const { title, body, path } = JSON.parse(payload);
			assert.equal(title, `Swim ${run}`);
			heard.push(`${endpoint.split("/").at(-1)} ${body} ${path}`);
		},
	);
	/** What was sent since last asked. */
	const news = async () => {
		await new Promise((resolve) => setTimeout(resolve, 150));
		const all = heard;
		heard = [];
		return all;
	};
	try {
		for (const [who, name] of [
			[kal, "kal"],
			[eve, "eve"],
		] as const)
			await who.reminders.challengesOn({
				device: {
					endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
					p256dh: "key",
					auth: "auth",
				},
			});
		const { id } = await kal.challenges.create({
			name: `Swim ${run}`,
			about: "",
			color: "green",
			kind: "keep",
			target: 1,
			period: "day",
			startsOn: today,
			endsOn: addDays(today, 3),
			open: false,
			habitId: null,
			today,
		});
		const page = `/challenges/${id}`;
		const them = { id, username: names.eve };
		await kal.challenges.invite(them);
		await kal.challenges.invite(them); // nothing new
		assert.deepEqual(await news(), [`eve ${names.kal} invited you. ${page}`]);
		await assert.rejects(eve.challenges.mute({ id, muted: true }), {
			code: "NOT_FOUND", // not in it yet
		});
		await eve.challenges.join({ id, today, habitId: null });
		assert.deepEqual(await news(), [`kal ${names.eve} joined. ${page}`]);
		const post = { id, today, note: "", pictures: [] };
		await eve.challenges.post({ ...post, note: "Cold!" });
		assert.deepEqual(await news(), [`kal ${names.eve}: Cold! ${page}`]);

		// Muted: only for whoever muted it, and nobody else is told.
		await kal.challenges.mute({ id, muted: true });
		assert.equal((await kal.challenges.get({ id, today })).muted, true);
		assert.equal((await eve.challenges.get({ id, today })).muted, false);
		await eve.challenges.post({ ...post, note: "Again" });
		await kal.challenges.post({ ...post, note: "Nice" });
		assert.deepEqual(await news(), [`eve ${names.kal}: Nice ${page}`]);
		await kal.challenges.mute({ id, muted: false });

		// Over and over is only heard a few times.
		const heardOf: string[] = [];
		for (let i = 0; i < 5; i++) {
			await eve.challenges.leave({ id });
			await kal.challenges.invite(them);
			await eve.challenges.join({
				id,
				today,
				habitId: (await habit(eve, `Swim ${run}`)).id,
			});
			heardOf.push(...(await news()));
		}
		const count = (text: string) =>
			heardOf.filter((line) => line.includes(text)).length;
		// Eve joined it once before. Invites count for all of Kal's challenges together.
		assert.deepEqual([count("left."), count("joined.")], [3, 2]);
		assert.ok(count("invited") < 3);

		await kal.challenges.removePerson(them);
		assert.deepEqual(await news(), [
			`eve ${names.kal} took you out. /app/challenges`,
		]);
		await kal.challenges.invite(them);
		await kal.challenges.remove({ id }); // only invited, so there's nothing to tell
		assert.deepEqual(await news(), []);
	} finally {
		await db
			.delete(s.pushSubscription)
			.where(inArray(s.pushSubscription.userId, ids));
		send.mock.restore();
	}
});

test("open pages hear about changes to what they show, and nothing else", async () => {
	const app = express();
	const server = app.listen(0);
	startLive(server, app);
	const { port } = server.address() as { port: number };
	/** Why it's refused, or a way to count what it has heard since last asked. */
	const open = (
		auth: object,
		cookie = "",
		options: Partial<ManagerOptions> = {},
		origin = env.WEB_ORIGINS[0] ?? "",
	) =>
		new Promise<string | (() => number)>((resolve) => {
			const socket = connect(`http://localhost:${port}`, {
				path: "/trpc/live",
				auth,
				extraHeaders: { cookie, origin },
				forceNew: true,
				reconnection: false,
				...options,
			});
			let heard = 0;
			socket.on("changed", () => heard++);
			socket.on("connect_error", (error) => {
				socket.disconnect();
				resolve(error.message);
			});
			socket.on("connect", () =>
				resolve(() => {
					const count = heard;
					heard = 0;
					return count;
				}),
			);
		});
	const page = async (...args: Parameters<typeof open>) => {
		const heard = await open(...args);
		assert.ok(typeof heard === "function", String(heard));
		return heard;
	};
	const settle = () => new Promise((resolve) => setTimeout(resolve, 150));
	const [kalCookie = "", eveCookie = ""] = cookies;

	try {
		const { id } = await kal.challenges.create({
			name: `Live ${run}`,
			about: "",
			color: "green",
			kind: "keep",
			target: 1,
			period: "day",
			startsOn: today,
			endsOn: addDays(today, 3),
			open: false,
			habitId: null,
			today,
		});
		const no = "Not found";
		assert.equal(await open({}), no);
		assert.equal(await open({ challenge: id }), no);
		assert.equal(await open({ challenge: id }, eveCookie), no);
		assert.equal(await open({ challenge: "nope" }, kalCookie), no);
		for (const transports of [["polling"], ["websocket"]])
			assert.match(
				String(
					await open(
						{ challenge: id },
						kalCookie,
						{ transports },
						"https://evil.example",
					),
				),
				/poll error|websocket error/,
			);

		// One over HTTP alone, for networks that block WebSockets.
		const kalSees = await page({ challenge: id }, kalCookie, {
			transports: ["polling"],
		});
		const eveList = await page({}, eveCookie, { transports: ["websocket"] });
		await kal.challenges.invite({ id, username: names.eve });
		await settle();
		assert.deepEqual([kalSees(), eveList()], [1, 1]);

		await eve.challenges.join({ id, today, habitId: null });
		const eveSees = await page({ challenge: id }, eveCookie);
		await settle();
		kalSees();
		eveList();
		// A tick reaches everyone looking at the leaderboard, but no lists.
		const walk = await habit(eve, `Live ${run}`);
		await eve.habits.mark({ id: walk.id, day: today, count: 1 });
		await settle();
		assert.deepEqual([kalSees(), eveSees(), eveList()], [1, 1, 0]);
		await eve.challenges.post({ id, today, note: "Done", pictures: [] });
		await settle();
		assert.deepEqual([kalSees(), eveSees()], [1, 1]);
		const [post] = (await kal.challenges.get({ id, today })).posts;
		await kal.challenges.removePost({ id: post?.id ?? "" });
		await settle();
		assert.equal(eveSees(), 1);
		kalSees();

		// Nothing else they do is given away, and neither is a change that failed.
		await eve.habits.add({ ...reading, name: "Quiet" });
		const quiet = await habit(eve, "Quiet");
		await eve.habits.mark({ id: quiet.id, day: today, count: 1 });
		await assert.rejects(
			kal.habits.mark({ id: walk.id, day: today, count: 0 }),
		);
		await settle();
		assert.equal(kalSees(), 0);

		// Someone taken out hears of it, though they're no longer in it afterwards.
		await kal.challenges.removePerson({ id, username: names.eve });
		await settle();
		assert.deepEqual([eveSees(), eveList()], [1, 1]);
		await kal.challenges.remove({ id });
		await settle();
		kalSees();
		eveSees();
		eveList();

		// A shared area: its own habits and one-offs, until it's gone.
		await kal.areas.add({ name: "Live", color: "green" });
		const areaId = (await kal.tracked()).areas.find(
			(a) => a.name === "Live",
		)?.id;
		assert.ok(areaId);
		const what = { areaId };
		await kal.shares.setLink({ what, on: true });
		const { link } = await kal.shares.get(what);
		const visitor = await page({ share: link });
		await kal.shares.addPerson({ what, username: names.eve });
		await settle();
		assert.deepEqual([visitor(), eveList()], [1, 1]);
		await kal.wins.add({ areaId, day: today, text: "Ran" });
		await settle();
		assert.deepEqual([visitor(), eveList()], [1, 0]);
		await kal.wins.add({ areaId: null, day: today, text: "Secret" });
		await kal.plans.add({
			areaId,
			day: today,
			text: "Later",
			repeat: null,
			doneUntil: null,
		});
		await settle();
		assert.equal(visitor(), 0);
		const { wins, plans } = await kal.tracked();
		const ran = wins.find((w) => w.text === "Ran")?.id ?? "";
		await kal.wins.remove({ id: ran });
		await settle();
		assert.equal(visitor(), 1);
		const later = plans.find((p) => p.text === "Later")?.id ?? "";
		await kal.plans.done({ id: later, day: today });
		await settle();
		assert.equal(visitor(), 1);
		await kal.areas.remove({ id: areaId });
		await settle();
		assert.deepEqual([visitor(), eveList()], [1, 1]);
	} finally {
		await io.close();
	}
});

test("an email is added once it's confirmed, and gets you back in", async () => {
	const mail: string[] = [];
	const log = mock.method(console, "log", (text: string) => mail.push(text));
	const call = async (path: string, body: object, cookie = "") => {
		const origin = process.env.WEB_ORIGINS?.split(",")[0] ?? "";
		const res = await auth.handler(
			new Request(`${process.env.BETTER_AUTH_URL}/api/auth${path}`, {
				method: "POST",
				headers: { "content-type": "application/json", origin, cookie },
				body: JSON.stringify(body),
			}),
		);
		return res.status;
	};
	const emailOf = async (username: string) => {
		const [found] = await db
			.select({ email: s.user.email })
			.from(s.user)
			.where(eq(s.user.username, username));
		return found?.email;
	};
	const old = `${names.kal}@users.nzd.invalid`;
	const newEmail = `kal_${run}@example.com`;
	const [mine, eves] = cookies;
	const reset = (email: string) => call("/request-password-reset", { email });

	// Nothing goes to a placeholder.
	assert.equal(await reset(old), 200);
	assert.equal(await call("/send-verification-email", { email: old }), 404);
	// Changing it takes the password too.
	const change = (fields: object, cookie = mine) =>
		call("/change-email", { newEmail, password, ...fields }, cookie);
	assert.equal(await change({}, ""), 401);
	assert.equal(await change({ password: "wrong-password" }), 400);
	assert.equal(await change({ password: undefined }), 400);
	assert.equal(
		await change({ newEmail: `${names.eve}@users.nzd.invalid` }),
		400,
	);
	assert.equal(mail.length, 0);

	assert.equal(await change({}), 200);
	const link = mail.pop()?.match(/http\S+/)?.[0] ?? "";
	assert.equal(await emailOf(names.kal), old); // not until it's opened
	assert.equal(await reset(newEmail), 200);
	assert.equal(mail.length, 0);
	const opened = await auth.handler(new Request(link));
	assert.equal(opened.status, 302);
	assert.match(opened.headers.get("location") ?? "", /\/email-confirmed$/);
	assert.equal(await emailOf(names.kal), newEmail);

	// One that's taken looks the same, but nothing is sent.
	assert.equal(await change({}, eves), 200);
	assert.equal(mail.length, 0);

	assert.equal(await reset(newEmail.toUpperCase()), 200);
	const sent = mail.pop() ?? "";
	assert.ok(sent.includes(names.kal)); // in case they forgot that too
	const token = sent.match(/token=(\S+)/)?.[1];
	const newPassword = "battery-staple";
	const use = () => call("/reset-password", { token, newPassword });
	assert.equal(await use(), 200);
	assert.equal(await use(), 400); // only once
	const signIn = (pass: string) =>
		call("/sign-in/username", { username: names.kal, password: pass });
	assert.equal(await signIn(password), 401);
	assert.equal(await signIn(newPassword), 200);
	assert.equal(await change({ password: newPassword }), 401); // logged out everywhere
	log.mock.restore();
});
