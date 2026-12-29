import { schema as s } from "@nzd/db";
import { MAX_MILESTONES } from "@nzd/db/rules";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../init.ts";
import {
	anyDay,
	assertOwnArea,
	line,
	newId,
	notFound,
	pastDay,
} from "../shared.ts";

const id = z.uuid();
const text = line(200);
const fields = z.object({
	/** Only for one that's open-ended. */
	name: text.nullable(),
	start: text,
	aimFor: anyDay.nullable(),
});
/** In order. The last one is the finish line, unless the goal is open-ended. */
const milestones = <T extends z.ZodType>(one: T) =>
	z.array(one).max(MAX_MILESTONES);
const hasEnd = (goal: { name: string | null; milestones: unknown[] }) =>
	goal.name !== null || goal.milestones.length > 0;
const noEnd = "Add a finish line, or make it open-ended";
const own = (userId: string, id: string) =>
	and(eq(s.goal.id, id), eq(s.goal.userId, userId));

export const goalsRouter = router({
	add: protectedProcedure
		.input(
			fields
				.extend({
					id: newId,
					areaId: id.nullable(),
					startedOn: pastDay,
					milestones: milestones(z.object({ id: newId, text })),
				})
				.refine(hasEnd, noEnd),
		)
		.mutation(async ({ ctx, input: { milestones, ...goal } }) => {
			const userId = ctx.session.user.id;
			await assertOwnArea(ctx.db, userId, goal.areaId);
			await ctx.db.transaction(async (tx) => {
				const [added] = await tx
					.insert(s.goal)
					.values({ ...goal, userId })
					.onConflictDoNothing()
					.returning({ id: s.goal.id });
				if (!added || !milestones.length) return;
				await tx.insert(s.milestone).values(
					milestones.map((milestone, position) => ({
						...milestone,
						goalId: added.id,
						position,
					})),
				);
			});
		}),

	/** Takes the whole list: ones that are there are kept, others are new, and the rest go. */
	update: protectedProcedure
		.input(
			fields
				.extend({
					id,
					milestones: milestones(z.object({ id: id.optional(), text })),
				})
				.refine(hasEnd, noEnd),
		)
		.mutation(({ ctx, input: { id: goalId, milestones, ...goal } }) =>
			ctx.db.transaction(async (tx) => {
				const found = await tx
					.update(s.goal)
					.set(goal)
					.where(own(ctx.session.user.id, goalId))
					.returning({ id: s.goal.id });
				if (!found.length) throw notFound();
				const kept = milestones.flatMap((m) => m.id ?? []);
				// What a reached one became stays: it was still done.
				await tx
					.delete(s.milestone)
					.where(
						and(
							eq(s.milestone.goalId, goalId),
							notInArray(s.milestone.id, kept),
						),
					);
				for (const [position, { id, text }] of milestones.entries()) {
					const rows = await tx
						.insert(s.milestone)
						.values({ id, goalId, position, text })
						.onConflictDoUpdate({
							target: s.milestone.id,
							set: { position, text },
							// Never one from another goal.
							setWhere: eq(s.milestone.goalId, goalId),
						})
						.returning({ id: s.milestone.id });
					if (!rows.length) throw notFound();
				}
			}),
		),

	/**
	 * Writes down a one-off on the day a milestone was reached. Returns the one-off's id: removing
	 * that opens the milestone again.
	 */
	reach: protectedProcedure
		.input(z.object({ id, day: pastDay, winId: newId }))
		.mutation(({ ctx, input }) =>
			ctx.db.transaction(async (tx) => {
				const userId = ctx.session.user.id;
				// Locked, so two quick taps can't log it twice.
				const [found] = await tx
					.select({
						text: s.milestone.text,
						winId: s.milestone.winId,
						areaId: s.goal.areaId,
					})
					.from(s.milestone)
					.innerJoin(s.goal, eq(s.goal.id, s.milestone.goalId))
					.where(and(eq(s.milestone.id, input.id), eq(s.goal.userId, userId)))
					.for("update", { of: s.milestone });
				if (!found || found.winId) throw notFound();
				const [win] = await tx
					.insert(s.win)
					.values({
						id: input.winId,
						userId,
						areaId: found.areaId,
						text: found.text,
						day: input.day,
					})
					.returning({ id: s.win.id });
				if (!win) throw new Error("No one-off came back");
				await tx
					.update(s.milestone)
					.set({ winId: win.id })
					.where(eq(s.milestone.id, input.id));
				return win.id;
			}),
		),

	/** Takes some of them, such as an area's, in the order they should be in. */
	order: protectedProcedure
		.input(z.object({ ids: z.array(id).max(1000) }))
		.mutation(async ({ ctx, input: { ids } }) => {
			await ctx.db
				.update(s.goal)
				.set({
					position: sql`array_position(${sql.param(ids)}::uuid[], ${s.goal.id})`,
				})
				.where(
					and(inArray(s.goal.id, ids), eq(s.goal.userId, ctx.session.user.id)),
				);
		}),

	/** The milestones that were reached stay as one-offs. */
	remove: protectedProcedure
		.input(z.object({ id }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db.delete(s.goal).where(own(ctx.session.user.id, input.id));
		}),
});
