import { schema as s } from "@nzd/db";
import { planDay, REPEATS } from "@nzd/db/rules";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../init.ts";
import { anyDay, assertOwnArea, line, notFound, pastDay } from "../shared.ts";

const fields = z.object({
	areaId: z.uuid().nullable(),
	day: anyDay,
	text: line(200),
	repeat: z.enum(REPEATS).nullable(),
	doneUntil: anyDay.nullable(),
});
const id = z.uuid();
const own = (userId: string, id: string) =>
	and(eq(s.plan.id, id), eq(s.plan.userId, userId));

export const plansRouter = router({
	add: protectedProcedure.input(fields).mutation(async ({ ctx, input }) => {
		const userId = ctx.session.user.id;
		await assertOwnArea(ctx.db, userId, input.areaId);
		await ctx.db.insert(s.plan).values({ ...input, userId });
	}),

	update: protectedProcedure
		.input(fields.extend({ id }))
		.mutation(async ({ ctx, input: { id, ...plan } }) => {
			const userId = ctx.session.user.id;
			await assertOwnArea(ctx.db, userId, plan.areaId);
			const rows = await ctx.db
				.update(s.plan)
				.set(plan)
				.where(own(userId, id))
				.returning({ id: s.plan.id });
			if (!rows.length) throw notFound();
		}),

	/**
	 * Writes down a one-off on the day it was done. The plan goes, or moves to its next time if it
	 * repeats. Returns the one-off's id, to undo it with.
	 */
	done: protectedProcedure
		.input(z.object({ id, day: pastDay }))
		.mutation(({ ctx, input }) =>
			ctx.db.transaction(async (tx) => {
				const userId = ctx.session.user.id;
				// Locked, so two quick taps can't log a one-off twice.
				const [plan] = await tx
					.select()
					.from(s.plan)
					.where(own(userId, input.id))
					.for("update");
				if (!plan) throw notFound();
				if (plan.repeat) {
					// Doing it early counts for the one that's coming, and late for the one missed.
					await tx
						.update(s.plan)
						.set({ doneUntil: planDay(plan, input.day) })
						.where(eq(s.plan.id, plan.id));
				} else await tx.delete(s.plan).where(eq(s.plan.id, plan.id));
				const [win] = await tx
					.insert(s.win)
					.values({
						userId,
						areaId: plan.areaId,
						text: plan.text,
						day: input.day,
					})
					.returning({ id: s.win.id });
				if (!win) throw new Error("No one-off came back");
				return win.id;
			}),
		),

	remove: protectedProcedure
		.input(z.object({ id }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db.delete(s.plan).where(own(ctx.session.user.id, input.id));
		}),
});
