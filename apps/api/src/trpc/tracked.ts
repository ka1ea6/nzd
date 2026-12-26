import { type Db, schema as s } from "@nzd/db";
import type { Day, Entries } from "@nzd/db/rules";
import { asc, desc, eq } from "drizzle-orm";

/**
 * A person's whole history. The web app works out days and streaks from it with the shared rules,
 * so a tick updates every number on the page at once.
 * ponytail: sends every entry ever, about 17 bytes a tick; send a year at a time if that gets slow.
 */
export async function tracked(db: Db, userId: string) {
	const [areas, habits, entries, pauses, wins, plans, goals, milestones] =
		await Promise.all([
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
					/** When it was written down, which can be days later. */
					loggedAt: s.win.createdAt,
				})
				.from(s.win)
				.where(eq(s.win.userId, userId))
				.orderBy(desc(s.win.day), asc(s.win.createdAt)),
			db
				.select({
					id: s.plan.id,
					areaId: s.plan.areaId,
					day: s.plan.day,
					text: s.plan.text,
					repeat: s.plan.repeat,
					doneUntil: s.plan.doneUntil,
				})
				.from(s.plan)
				.where(eq(s.plan.userId, userId))
				.orderBy(asc(s.plan.day), asc(s.plan.createdAt)),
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
				.orderBy(asc(s.goal.createdAt)),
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
	const byHabit = new Map<
		string,
		{ entries: Entries; notes: Record<Day, string> }
	>();
	for (const { habitId, day, count, note } of entries) {
		const days = byHabit.get(habitId) ?? { entries: {}, notes: {} };
		days.entries[day] = count;
		if (note) days.notes[day] = note;
		byHabit.set(habitId, days);
	}
	return {
		areas,
		habits: habits.map(({ userId: _, archivedAt, ...h }) => ({
			...h,
			archived: archivedAt !== null,
			...(byHabit.get(h.id) ?? { entries: {}, notes: {} }),
			pauses: pauses.filter((p) => p.habitId === h.id),
		})),
		wins,
		plans,
		goals: goals.map((goal) => ({
			...goal,
			milestones: milestones
				.filter((m) => m.goalId === goal.id)
				.map(({ goalId: _, ...m }) => m),
		})),
	};
}
