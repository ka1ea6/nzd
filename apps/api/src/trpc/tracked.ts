import { type Db, schema as s } from "@nzd/db";
import type { Day, Entries } from "@nzd/db/rules";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

/** What was unticked stays around for a day. */
const isKept = ({ untickedAt }: { untickedAt: PgColumn }) =>
	or(isNull(untickedAt), sql`${untickedAt} > now() - interval '1 day'`);

export const sweepUnticked = (db: Db) =>
	Promise.all(
		[s.win, s.setback].map((table) =>
			db
				.delete(table)
				.where(sql`${table.untickedAt} <= now() - interval '1 day'`),
		),
	);

/** Those that count, and those that were unticked. */
function split<T extends { untickedAt: Date | null }>(all: T[]) {
	const strip = ({ untickedAt: _, ...one }: T) => one;
	return [
		all.filter((one) => !one.untickedAt).map(strip),
		all.filter((one) => one.untickedAt).map(strip),
	] as const;
}

/**
 * A person's whole history. The web app works out days and streaks from it with the shared rules,
 * so a tick updates every number on the page at once.
 * ponytail: sends every entry ever, about 17 bytes a tick; send a year at a time if that gets slow.
 */
export async function tracked(db: Db, userId: string) {
	const [
		areas,
		habits,
		entries,
		pauses,
		wins,
		setbacks,
		plans,
		steps,
		goals,
		milestones,
	] = await Promise.all([
		db
			.select({ id: s.area.id, name: s.area.name, color: s.area.color })
			.from(s.area)
			.where(eq(s.area.userId, userId))
			.orderBy(asc(s.area.createdAt), asc(s.area.name)),
		db
			.select()
			.from(s.habit)
			.where(eq(s.habit.userId, userId))
			.orderBy(asc(s.habit.createdAt)),
		db
			.select({
				habitId: s.habitEntry.habitId,
				day: s.habitEntry.day,
				count: s.habitEntry.count,
				note: s.habitEntry.note,
				minutes: s.habitEntry.minutes,
			})
			.from(s.habitEntry)
			.innerJoin(s.habit, eq(s.habit.id, s.habitEntry.habitId))
			.where(eq(s.habit.userId, userId)),
		db
			.select({
				id: s.habitPause.id,
				habitId: s.habitPause.habitId,
				from: s.habitPause.from,
				until: s.habitPause.until,
			})
			.from(s.habitPause)
			.innerJoin(s.habit, eq(s.habit.id, s.habitPause.habitId))
			.where(eq(s.habit.userId, userId))
			.orderBy(desc(s.habitPause.from)),
		db
			.select({
				id: s.win.id,
				areaId: s.win.areaId,
				day: s.win.day,
				text: s.win.text,
				note: s.win.note,
				minutes: s.win.minutes,
				/** When it was written down, which can be days later. */
				loggedAt: s.win.createdAt,
				untickedAt: s.win.untickedAt,
			})
			.from(s.win)
			.where(and(eq(s.win.userId, userId), isKept(s.win)))
			.orderBy(desc(s.win.day), asc(s.win.createdAt)),
		db
			.select({
				id: s.setback.id,
				areaId: s.setback.areaId,
				day: s.setback.day,
				text: s.setback.text,
				note: s.setback.note,
				minutes: s.setback.minutes,
				loggedAt: s.setback.createdAt,
				untickedAt: s.setback.untickedAt,
			})
			.from(s.setback)
			.where(and(eq(s.setback.userId, userId), isKept(s.setback)))
			.orderBy(desc(s.setback.day), asc(s.setback.createdAt)),
		db
			.select({
				id: s.plan.id,
				areaId: s.plan.areaId,
				day: s.plan.day,
				text: s.plan.text,
				repeat: s.plan.repeat,
				doneUntil: s.plan.doneUntil,
				countSteps: s.plan.countSteps,
				winId: s.plan.winId,
			})
			.from(s.plan)
			.where(eq(s.plan.userId, userId))
			.orderBy(asc(s.plan.day), asc(s.plan.createdAt)),
		db
			.select({
				id: s.planStep.id,
				planId: s.planStep.planId,
				text: s.planStep.text,
				day: s.planStep.day,
				time: s.planStep.time,
				winId: s.planStep.winId,
				doneOn: s.planStep.doneOn,
				countedOn: s.win.day,
			})
			.from(s.planStep)
			.innerJoin(s.plan, eq(s.plan.id, s.planStep.planId))
			.leftJoin(s.win, eq(s.win.id, s.planStep.winId))
			.where(eq(s.plan.userId, userId))
			.orderBy(asc(s.planStep.position)),
		db
			.select({
				id: s.goal.id,
				areaId: s.goal.areaId,
				name: s.goal.name,
				start: s.goal.start,
				startedOn: s.goal.startedOn,
				aimFor: s.goal.aimFor,
			})
			.from(s.goal)
			.where(eq(s.goal.userId, userId))
			// Those never moved have no position, and come last.
			.orderBy(asc(s.goal.position), asc(s.goal.createdAt)),
		db
			.select({
				id: s.milestone.id,
				goalId: s.milestone.goalId,
				text: s.milestone.text,
				winId: s.milestone.winId,
				reachedOn: s.win.day,
			})
			.from(s.milestone)
			.innerJoin(s.goal, eq(s.goal.id, s.milestone.goalId))
			.leftJoin(s.win, eq(s.win.id, s.milestone.winId))
			.where(eq(s.goal.userId, userId))
			.orderBy(asc(s.milestone.position)),
	]);
	const nothing = () => ({
		entries: {} as Entries,
		notes: {} as Record<Day, string>,
		/** How long it took, on the days they said. */
		minutes: {} as Record<Day, number>,
	});
	const byHabit = new Map<string, ReturnType<typeof nothing>>();
	for (const { habitId, day, count, note, minutes } of entries) {
		const days = byHabit.get(habitId) ?? nothing();
		days.entries[day] = count;
		if (note) days.notes[day] = note;
		if (minutes) days.minutes[day] = minutes;
		byHabit.set(habitId, days);
	}
	const [ticked, untickedWins] = split(wins);
	const [back, untickedSetbacks] = split(setbacks);
	return {
		areas,
		habits: habits.map(({ userId: _, archivedAt, ...h }) => ({
			...h,
			archived: archivedAt !== null,
			...(byHabit.get(h.id) ?? nothing()),
			pauses: pauses.filter((p) => p.habitId === h.id),
		})),
		wins: ticked,
		setbacks: back,
		/** These count for nothing. */
		unticked: { wins: untickedWins, setbacks: untickedSetbacks },
		plans: plans.map((plan) => ({
			...plan,
			steps: steps
				.filter((step) => step.planId === plan.id)
				.map(({ planId: _, countedOn, ...step }) => ({
					...step,
					time: step.time?.slice(0, 5) ?? null,
					doneOn: countedOn ?? step.doneOn,
				})),
		})),
		goals: goals.map((goal) => ({
			...goal,
			milestones: milestones
				.filter((m) => m.goalId === goal.id)
				.map(({ goalId: _, ...m }) => m),
		})),
	};
}
