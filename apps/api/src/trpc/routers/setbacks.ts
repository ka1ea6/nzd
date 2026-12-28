import { schema as s } from "@nzd/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../init.ts";
import { assertOwnArea, line, newId, notFound, pastDay } from "../shared.ts";

export const setbacksRouter = router({
	add: protectedProcedure
		.input(
			z.object({
				id: newId,
				areaId: z.uuid().nullable(),
				day: pastDay,
				text: line(200),
				note: z.string().trim().max(200).nullable(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			await assertOwnArea(ctx.db, userId, input.areaId);
			await ctx.db
				.insert(s.setback)
				.values({ ...input, note: input.note || null, userId })
				.onConflictDoNothing();
		}),

	update: protectedProcedure
		.input(
			z.object({
				id: z.uuid(),
				areaId: z.uuid().nullable(),
				text: line(200),
				note: z.string().trim().max(200).nullable(),
			}),
		)
		.mutation(async ({ ctx, input: { id, ...fields } }) => {
			const userId = ctx.session.user.id;
			await assertOwnArea(ctx.db, userId, fields.areaId);
			const found = await ctx.db
				.update(s.setback)
				.set({ ...fields, note: fields.note || null })
				.where(and(eq(s.setback.id, id), eq(s.setback.userId, userId)))
				.returning({ id: s.setback.id });
			if (!found.length) throw notFound();
		}),

	/** Unticked, it counts for nothing, and goes for good after a day. */
	tick: protectedProcedure
		.input(z.object({ id: z.uuid(), done: z.boolean() }))
		.mutation(async ({ ctx, input }) => {
			const found = await ctx.db
				.update(s.setback)
				.set({ untickedAt: input.done ? null : new Date() })
				.where(
					and(
						eq(s.setback.id, input.id),
						eq(s.setback.userId, ctx.session.user.id),
					),
				)
				.returning({ id: s.setback.id });
			if (!found.length) throw notFound();
		}),

	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(s.setback)
				.where(
					and(
						eq(s.setback.id, input.id),
						eq(s.setback.userId, ctx.session.user.id),
					),
				);
		}),
});
