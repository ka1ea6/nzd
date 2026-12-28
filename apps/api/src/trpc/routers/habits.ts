import { type Db, schema as s } from "@nzd/db";
import {
	addDays,
	KINDS,
	MAX_COUNT,
	MAX_TARGET,
	MAX_WEIGHT,
	PERIODS,
} from "@nzd/db/rules";
import { TRPCError } from "@trpc/server";
import { and, eq, gte, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../init.ts";
import {
	anyDay,
	assertOwnArea,
	line,
	minutes,
	newId,
	notFound,
	pastDay,
	uniqueName,
} from "../shared.ts";

const fields = z
	.object({
		/** Only for a new one. */
		id: newId,
		name: line(60),
		areaId: z.uuid().nullable(),
		kind: z.enum(KINDS),
		target: z.number().int().min(0).max(999),
		period: z.enum(PERIODS),
		weight: z.number().int().min(1).max(MAX_WEIGHT),
		since: pastDay.nullable(),
	})
	.superRefine((h, ctx) => {
		const issue = (path: string, message: string) =>
			ctx.addIssue({ code: "custom", path: [path], message });
		const max = MAX_TARGET[h.period];
		if (h.kind === "keep" && (h.target < 1 || h.target > max))
			issue("target", `Use a number from 1 to ${max}`);
		// "Not at all" is 0 a day; any other limit is at least 1.
		if (h.kind === "stop" && h.target === 0 && h.period !== "day")
			issue("target", "Use a number from 1");
		if (h.kind === "stop" && !h.since) issue("since", "Pick a start date");
	});

export async function ownHabit(db: Db, userId: string, id: string) {
	const [habit] = await db
		.select()
		.from(s.habit)
		.where(and(eq(s.habit.id, id), eq(s.habit.userId, userId)));
	if (!habit) throw notFound();
	return habit;
}

/** Adding the name of an archived habit brings it back with its history. */
export async function addHabit(
	db: Db,
	userId: string,
	input: z.infer<typeof fields>,
) {
	await assertOwnArea(db, userId, input.areaId);
	// It keeps its old weight, since the form for a new habit doesn't ask for one.
	const { id: _id, weight: _weight, ...rest } = input;
	const [restored] = await db
		.update(s.habit)
		.set({ ...rest, archivedAt: null })
		.where(
			and(
				eq(s.habit.userId, userId),
				eq(sql`lower(${s.habit.name})`, input.name.toLowerCase()),
				isNotNull(s.habit.archivedAt),
				// A tick and a slip are stored alike, so a habit can't come back as the other type.
				eq(s.habit.kind, input.kind),
			),
		)
		.returning({ id: s.habit.id });
	if (restored) return restored.id;
	const [added] = await uniqueName(
		"a habit",
		db
			.insert(s.habit)
			.values({ ...input, userId })
			.returning({ id: s.habit.id }),
	);
	if (!added) throw notFound();
	return added.id;
}

export const habitsRouter = router({
	add: protectedProcedure.input(fields).mutation(async ({ ctx, input }) => {
		await addHabit(ctx.db, ctx.session.user.id, input);
	}),

	update: protectedProcedure
		.input(z.object({ id: z.uuid(), habit: fields }))
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const found = await ownHabit(ctx.db, userId, input.id);
			if (found.kind !== input.habit.kind)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "A habit can't change type. Remove it and add a new one.",
				});
			await assertOwnArea(ctx.db, userId, input.habit.areaId);
			const { id: _, ...habit } = input.habit;
			await uniqueName(
				"a habit",
				ctx.db.update(s.habit).set(habit).where(eq(s.habit.id, input.id)),
			);
		}),

	archive: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ownHabit(ctx.db, ctx.session.user.id, input.id);
			await ctx.db
				.update(s.habit)
				.set({ archivedAt: new Date() })
				.where(eq(s.habit.id, input.id));
		}),

	/** Deletes it for good, with everything logged for it. That also leaves any challenge it's for. */
	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ownHabit(ctx.db, ctx.session.user.id, input.id);
			await ctx.db.delete(s.habit).where(eq(s.habit.id, input.id));
		}),

	/** Sets the day's count rather than adding to it, so a double tap or a retry can't miscount. */
	mark: protectedProcedure
		.input(
			z.object({
				id: z.uuid(),
				day: pastDay,
				count: z.number().int().min(0).max(MAX_COUNT),
			}),
		)
		.mutation(async ({ ctx, input: { id, day, count } }) => {
			const habit = await ownHabit(ctx.db, ctx.session.user.id, id);
			if (count === 0) {
				await ctx.db
					.delete(s.habitEntry)
					.where(and(eq(s.habitEntry.habitId, id), eq(s.habitEntry.day, day)));
				return;
			}
			// Only slips and "8 times a day" count past one; any other habit is a tick.
			const several =
				habit.kind === "stop" || (habit.period === "day" && habit.target > 1);
			const value = several ? count : 1;
			await ctx.db
				.insert(s.habitEntry)
				.values({ habitId: id, day, count: value })
				.onConflictDoUpdate({
					target: [s.habitEntry.habitId, s.habitEntry.day],
					set: { count: value },
				});
		}),

	/** A note on a day it was logged, and how long it took. An empty note clears it. */
	note: protectedProcedure
		.input(
			z.object({
				id: z.uuid(),
				day: pastDay,
				note: z.string().trim().max(500),
				minutes,
			}),
		)
		.mutation(async ({ ctx, input: { id, day, note, minutes } }) => {
			await ownHabit(ctx.db, ctx.session.user.id, id);
			const rows = await ctx.db
				.update(s.habitEntry)
				.set({ note: note || null, minutes })
				.where(and(eq(s.habitEntry.habitId, id), eq(s.habitEntry.day, day)))
				.returning({ day: s.habitEntry.day });
			if (!rows.length) throw notFound();
		}),

	pause: protectedProcedure
		.input(
			z
				.object({
					id: z.uuid(),
					pauseId: newId,
					from: anyDay,
					until: anyDay.nullable(),
				})
				.refine((p) => !p.until || p.until >= p.from, {
					error: "The last day is before the first",
				}),
		)
		.mutation(async ({ ctx, input: { id, pauseId, from, until } }) => {
			const habit = await ownHabit(ctx.db, ctx.session.user.id, id);
			if (habit.kind === "stop")
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Only habits you keep doing can be paused.",
				});
			await ctx.db
				.insert(s.habitPause)
				.values({ id: pauseId, habitId: id, from, until })
				.onConflictDoNothing();
		}),

	/** Ends whatever pause covers today, which counts as the first day back. */
	resume: protectedProcedure
		.input(z.object({ id: z.uuid(), today: pastDay }))
		.mutation(async ({ ctx, input: { id, today } }) => {
			await ownHabit(ctx.db, ctx.session.user.id, id);
			const p = s.habitPause;
			const covers = and(
				eq(p.habitId, id),
				lte(p.from, today),
				or(isNull(p.until), gte(p.until, today)),
			);
			await ctx.db.transaction(async (tx) => {
				await tx.delete(p).where(and(covers, eq(p.from, today)));
				await tx
					.update(p)
					.set({ until: addDays(today, -1) })
					.where(covers);
			});
		}),

	removePause: protectedProcedure
		.input(z.object({ id: z.uuid(), pauseId: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ownHabit(ctx.db, ctx.session.user.id, input.id);
			await ctx.db
				.delete(s.habitPause)
				.where(
					and(
						eq(s.habitPause.id, input.pauseId),
						eq(s.habitPause.habitId, input.id),
					),
				);
		}),
});
