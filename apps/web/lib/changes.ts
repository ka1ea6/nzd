import type { AppRouter } from "@nzd/api/trpc";
import { addDays, isStepDone, planDay } from "@nzd/db/rules";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";

// What each change does to everything that's tracked, so it shows before the server has answered.
// Each must be safe to apply twice: the server's own answer may already have it in.

type In = inferRouterInputs<AppRouter>;
export type Data = inferRouterOutputs<AppRouter>["tracked"];
export type Change<I> = (data: Data, input: I) => Data;

/** What's added needs its id up front, to be used while it's still being saved. */
type WithId<I> = Omit<I, "id"> & { id: string };
type WithWin<I> = Omit<I, "winId"> & { winId: string };
type Milestones<I> = Omit<I, "milestones"> & {
	milestones: { id: string; text: string }[];
};
type PlanStep = {
	id: string;
	text: string;
	day: string | null;
	time: string | null;
	winId: string | null;
	doneOn: string | null;
};
type WithSteps<I> = Omit<I, "steps" | "countSteps"> & {
	id: string;
	countSteps: boolean;
	steps: PlanStep[];
};

export const newId = () => crypto.randomUUID();

/** The same as the API's `line`. */
const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
const same = (a: string, b: string) =>
	tidy(a).toLowerCase() === tidy(b).toLowerCase();

const has = (list: { id: string }[], id: string) =>
	list.some((one) => one.id === id);
const without = <T extends { id: string }>(list: T[], id: string) =>
	list.filter((one) => one.id !== id);
const edit = <T extends { id: string }>(
	list: T[],
	id: string,
	change: (one: T) => Partial<T>,
) => list.map((one) => (one.id === id ? { ...one, ...change(one) } : one));
/** Newest day first, and in the order they were logged within a day. */
const byDay = <T extends { day: string }>(list: T[]) =>
	list.toSorted((a, b) => b.day.localeCompare(a.day));

/** Whether another habit has this name. An archived one of the same type comes back instead. */
export const isHabitTaken = (
	{ habits }: Data,
	{ id, name, kind }: { id?: string; name: string; kind: string },
) =>
	habits.some(
		(h) =>
			h.id !== id &&
			same(h.name, name) &&
			(id !== undefined || !h.archived || h.kind !== kind),
	);
export const isAreaTaken = (
	areas: Data["areas"],
	{ id, name }: { id?: string; name: string },
) => areas.some((a) => a.id !== id && same(a.name, name));

export const mark: Change<In["habits"]["mark"]> = (
	data,
	{ id, day, count },
) => ({
	...data,
	habits: edit(
		data.habits,
		id,
		({ entries: { [day]: _, ...entries }, notes, minutes }) =>
			count > 0
				? { entries: { ...entries, [day]: count } }
				: {
						entries,
						notes: { ...notes, [day]: "" },
						minutes: { ...minutes, [day]: 0 },
					},
	),
});

export const noteHabit: Change<In["habits"]["note"]> = (
	data,
	{ id, day, note, minutes },
) => ({
	...data,
	habits: edit(data.habits, id, (h) => ({
		notes: { ...h.notes, [day]: note.trim() },
		// Left out, it stays as it was.
		minutes:
			minutes === undefined ? h.minutes : { ...h.minutes, [day]: minutes ?? 0 },
	})),
});

export const addHabit: Change<WithId<In["habits"]["add"]>> = (data, input) => {
	const { id, weight, ...fields } = { ...input, name: tidy(input.name) };
	const old = data.habits.find((h) => same(h.name, fields.name));
	if (old)
		return old.archived && old.kind === fields.kind
			? {
					...data,
					habits: edit(data.habits, old.id, () => ({
						...fields,
						archived: false,
					})),
				}
			: data;
	const habit = {
		...fields,
		id,
		weight,
		archived: false,
		createdAt: new Date(),
		entries: {},
		notes: {},
		minutes: {},
		pauses: [],
	};
	return { ...data, habits: [...data.habits, habit] };
};

export const updateHabit: Change<In["habits"]["update"]> = (
	data,
	{ id, habit: { id: _, ...habit } },
) => ({
	...data,
	habits: edit(data.habits, id, () => ({ ...habit, name: tidy(habit.name) })),
});

export const archiveHabit: Change<In["habits"]["archive"]> = (
	data,
	{ id },
) => ({ ...data, habits: edit(data.habits, id, () => ({ archived: true })) });

export const removeHabit: Change<In["habits"]["remove"]> = (data, { id }) => ({
	...data,
	habits: without(data.habits, id),
});

export const pauseHabit: Change<
	Omit<In["habits"]["pause"], "pauseId"> & { pauseId: string }
> = (data, { id, pauseId, from, until }) => ({
	...data,
	habits: edit(data.habits, id, ({ pauses }) => ({
		pauses: [
			...without(pauses, pauseId),
			{ id: pauseId, habitId: id, from, until },
		].toSorted((a, b) => b.from.localeCompare(a.from)),
	})),
});

export const resumeHabit: Change<In["habits"]["resume"]> = (
	data,
	{ id, today },
) => ({
	...data,
	habits: edit(data.habits, id, ({ pauses }) => ({
		pauses: pauses
			.filter((p) => p.from !== today)
			.map((p) =>
				p.from < today && (!p.until || p.until >= today)
					? { ...p, until: addDays(today, -1) }
					: p,
			),
	})),
});

export const removePause: Change<In["habits"]["removePause"]> = (
	data,
	{ id, pauseId },
) => ({
	...data,
	habits: edit(data.habits, id, ({ pauses }) => ({
		pauses: without(pauses, pauseId),
	})),
});

export const addWin: Change<WithId<In["wins"]["add"]>> = (data, input) =>
	has(data.wins, input.id)
		? data
		: {
				...data,
				wins: byDay([
					...data.wins,
					{
						...input,
						text: tidy(input.text),
						note: input.note?.trim() || null,
						minutes: input.minutes || null,
						loggedAt: new Date(),
					},
				]),
			};

/** What it was from, a milestone or a plan or its step, opens again. */
export const removeWin: Change<In["wins"]["remove"]> = (data, { id }) => ({
	...data,
	wins: without(data.wins, id),
	unticked: { ...data.unticked, wins: without(data.unticked.wins, id) },
	goals: data.goals.map((goal) => ({
		...goal,
		milestones: goal.milestones.map((m) =>
			m.winId === id ? { ...m, winId: null, reachedOn: null } : m,
		),
	})),
	plans: data.plans.map((plan) => ({
		...plan,
		winId: plan.winId === id ? null : plan.winId,
		steps: plan.steps.map((step) =>
			step.winId === id ? { ...step, winId: null, doneOn: null } : step,
		),
	})),
});

export const addSetback: Change<WithId<In["setbacks"]["add"]>> = (
	data,
	input,
) =>
	has(data.setbacks, input.id)
		? data
		: {
				...data,
				setbacks: byDay([
					...data.setbacks,
					{
						...input,
						text: tidy(input.text),
						note: input.note?.trim() || null,
						minutes: input.minutes || null,
						loggedAt: new Date(),
					},
				]),
			};

export const removeSetback: Change<In["setbacks"]["remove"]> = (
	data,
	{ id },
) => ({
	...data,
	setbacks: without(data.setbacks, id),
	unticked: { ...data.unticked, setbacks: without(data.unticked.setbacks, id) },
});

/** Takes it from one list to where it was in the other, unless it's there already. */
const move = <T extends { id: string; day: string; loggedAt: Date }>(
	from: T[],
	to: T[],
	id: string,
): [T[], T[]] => {
	const one = from.find((o) => o.id === id);
	if (!one) return [from, to];
	const all = [...without(to, id), one];
	return [
		without(from, id),
		byDay(all.sort((a, b) => a.loggedAt.getTime() - b.loggedAt.getTime())),
	];
};

/** Unticked, it counts for nothing, but stays around for a day. */
export const tickWin: Change<In["wins"]["tick"]> = (data, { id, done }) => {
	let { wins, unticked } = data;
	let off = unticked.wins;
	if (done) [off, wins] = move(off, wins, id);
	else [wins, off] = move(wins, off, id);
	return { ...data, wins, unticked: { ...unticked, wins: off } };
};

export const tickSetback: Change<In["setbacks"]["tick"]> = (
	data,
	{ id, done },
) => {
	let { setbacks, unticked } = data;
	let off = unticked.setbacks;
	if (done) [off, setbacks] = move(off, setbacks, id);
	else [setbacks, off] = move(setbacks, off, id);
	return { ...data, setbacks, unticked: { ...unticked, setbacks: off } };
};

export const updateWin: Change<In["wins"]["update"]> = (
	data,
	{ id, areaId, text, note, minutes },
) => {
	const change = () => ({
		areaId,
		text: tidy(text),
		note: note?.trim() || null,
		minutes: minutes || null,
	});
	return {
		...data,
		wins: edit(data.wins, id, change),
		unticked: {
			...data.unticked,
			wins: edit(data.unticked.wins, id, change),
		},
	};
};

export const updateSetback: Change<In["setbacks"]["update"]> = (
	data,
	{ id, areaId, text, note, minutes },
) => {
	const change = () => ({
		areaId,
		text: tidy(text),
		note: note?.trim() || null,
		minutes: minutes || null,
	});
	return {
		...data,
		setbacks: edit(data.setbacks, id, change),
		unticked: {
			...data.unticked,
			setbacks: edit(data.unticked.setbacks, id, change),
		},
	};
};

/** Steps already done get a one-off if they count now, or lose it if they don't. */
const setWins = (
	data: Data,
	{ steps, areaId, countSteps }: WithSteps<In["plans"]["add"]>,
) =>
	steps.reduce((now, { winId, doneOn, text }) => {
		if (!winId) return now;
		if (!countSteps) return removeWin(now, { id: winId });
		return doneOn ? addWin(now, { id: winId, areaId, day: doneOn, text }) : now;
	}, data);

/** A plan as the server would send it back. */
const planFrom = (
	{ wins }: Data,
	{ steps, ...plan }: WithSteps<In["plans"]["add"]>,
): Omit<Data["plans"][number], "winId"> => ({
	id: plan.id,
	areaId: plan.areaId,
	day: plan.day,
	text: tidy(plan.text),
	repeat: plan.repeat,
	doneUntil: plan.doneUntil,
	countSteps: plan.countSteps,
	steps: steps.map(({ id, text, day, time, winId, doneOn }) => {
		const win = wins.find((w) => w.id === winId);
		return {
			id,
			text: tidy(text),
			day: plan.repeat ? null : day,
			time: plan.repeat || !day ? null : time,
			winId: win?.id ?? null,
			doneOn: win?.day ?? doneOn,
		};
	}),
});

export const addPlan: Change<WithSteps<In["plans"]["add"]>> = (data, input) => {
	if (has(data.plans, input.id)) return data;
	const next = setWins(data, input);
	const plan = { ...planFrom(next, input), winId: null };
	return { ...next, plans: [...next.plans, plan] };
};

export const updatePlan: Change<WithSteps<In["plans"]["update"]>> = (
	data,
	input,
) => {
	const next = setWins(data, input);
	return {
		...next,
		plans: edit(next.plans, input.id, () => planFrom(next, input)),
	};
};

/** One that repeats goes on as a new plan, `next`. */
export const finishPlan: Change<
	Omit<WithWin<In["plans"]["done"]>, "next"> & {
		next: { id: string; stepIds: string[] };
	}
> = (data, { id, day, winId, next }) => {
	const plan = data.plans.find((p) => p.id === id);
	if (!plan || plan.winId || has(data.wins, winId)) return data;
	const due = planDay(plan, day);
	const again = {
		...plan,
		id: next.id,
		doneUntil: due,
		steps: plan.steps.map((step, i) => ({
			...step,
			id: next.stepIds[i] ?? step.id,
			winId: null,
			doneOn: null,
		})),
	};
	return {
		...addWin(data, { id: winId, areaId: plan.areaId, day, text: plan.text }),
		plans: [
			...edit(data.plans, id, ({ steps }) => ({
				winId,
				day: due,
				repeat: null,
				doneUntil: null,
				steps: steps.map((step) =>
					// What was ticked an earlier time round wasn't done this time.
					isStepDone(plan, step, day)
						? step
						: { ...step, winId: null, doneOn: null },
				),
			})),
			...(plan.repeat ? [again] : []),
		],
	};
};

/** No day opens it again. `winId` is only used if the plan's steps count. */
export const tickStep: Change<WithWin<In["plans"]["tick"]>> = (
	data,
	{ id, stepId, day, winId },
) => {
	const plan = data.plans.find((p) => p.id === id);
	const step = plan?.steps.find((s) => s.id === stepId);
	if (!plan || !step) return data;
	const counted = day && plan.countSteps;
	const next = counted
		? addWin(data, { id: winId, areaId: plan.areaId, day, text: step.text })
		: !day && step.winId
			? removeWin(data, { id: step.winId })
			: data;
	return {
		...next,
		plans: edit(next.plans, id, ({ steps }) => ({
			steps: edit(steps, stepId, () => ({
				winId: counted ? winId : null,
				doneOn: day,
			})),
		})),
	};
};

export const removePlan: Change<In["plans"]["remove"]> = (data, { id }) => ({
	...data,
	plans: without(data.plans, id),
});

const milestone = ({ id, text }: { id: string; text: string }) => ({
	id,
	text: tidy(text),
	winId: null,
	reachedOn: null,
});

export const addGoal: Change<Milestones<WithId<In["goals"]["add"]>>> = (
	data,
	{ milestones, ...goal },
) =>
	has(data.goals, goal.id)
		? data
		: {
				...data,
				goals: [
					...data.goals,
					{ ...goal, milestones: milestones.map(milestone) },
				],
			};

export const updateGoal: Change<Milestones<In["goals"]["update"]>> = (
	data,
	{ id, milestones, ...fields },
) => ({
	...data,
	goals: edit(data.goals, id, (goal) => ({
		...fields,
		milestones: milestones.map((m) => ({
			...(goal.milestones.find((old) => old.id === m.id) ?? milestone(m)),
			text: tidy(m.text),
		})),
	})),
});

export const reachMilestone: Change<WithWin<In["goals"]["reach"]>> = (
	data,
	{ id, day, winId },
) => {
	const goal = data.goals.find((g) => has(g.milestones, id));
	const found = goal?.milestones.find((m) => m.id === id);
	if (!goal || !found || has(data.wins, winId)) return data;
	return {
		...addWin(data, { id: winId, areaId: goal.areaId, day, text: found.text }),
		goals: edit(data.goals, goal.id, ({ milestones }) => ({
			milestones: edit(milestones, id, () => ({ winId, reachedOn: day })),
		})),
	};
};

/** Those named come first, in that order. */
export const orderGoals: Change<In["goals"]["order"]> = (data, { ids }) => ({
	...data,
	goals: [
		...ids.flatMap((id) => data.goals.find((g) => g.id === id) ?? []),
		...data.goals.filter((g) => !ids.includes(g.id)),
	],
});

export const removeGoal: Change<In["goals"]["remove"]> = (data, { id }) => ({
	...data,
	goals: without(data.goals, id),
});

export const addArea: Change<WithId<In["areas"]["add"]>> = (data, input) =>
	has(data.areas, input.id) || isAreaTaken(data.areas, { name: input.name })
		? data
		: { ...data, areas: [...data.areas, { ...input, name: tidy(input.name) }] };

export const updateArea: Change<In["areas"]["update"]> = (
	data,
	{ id, name, color },
) => ({
	...data,
	areas: edit(data.areas, id, () => ({ name: tidy(name), color })),
});

/** What was in it stays, without an area. */
export const removeArea: Change<In["areas"]["remove"]> = (data, { id }) => {
	const out = <T extends { areaId: string | null }>(list: T[]) =>
		list.map((one) => (one.areaId === id ? { ...one, areaId: null } : one));
	return {
		areas: without(data.areas, id),
		habits: out(data.habits),
		wins: out(data.wins),
		setbacks: out(data.setbacks),
		unticked: {
			wins: out(data.unticked.wins),
			setbacks: out(data.unticked.setbacks),
		},
		plans: out(data.plans),
		goals: out(data.goals),
	};
};
