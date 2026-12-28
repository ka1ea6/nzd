import { schema as s } from "@nzd/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../init.ts";
import {
	assertOwnArea,
	line,
	minutes,
	newId,
	note,
	notFound,
	pastDay,
} from "../shared.ts";

export const winsRouter = router({
	add: protectedProcedure
		.input(
			z.object({
				id: newId,
				areaId: z.uuid().nullable(),
				day: pastDay,
				text: line(200),
				note,
				minutes,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			await assertOwnArea(ctx.db, userId, input.areaId);
			// Already there if it was saved, but the answer got lost and it was tried again.
			await ctx.db
				.insert(s.win)
				.values({ ...input, userId })
				.onConflictDoNothing();
		}),

	update: protectedProcedure
		.input(
			z.object({
				id: z.uuid(),
				areaId: z.uuid().nullable(),
				text: line(200),
				note,
				minutes,
			}),
		)
		.mutation(async ({ ctx, input: { id, ...fields } }) => {
			const userId = ctx.session.user.id;
			await assertOwnArea(ctx.db, userId, fields.areaId);
			const found = await ctx.db
				.update(s.win)
				.set(fields)
				.where(and(eq(s.win.id, id), eq(s.win.userId, userId)))
				.returning({ id: s.win.id });
			if (!found.length) throw notFound();
		}),

	/** Unticked, it counts for nothing, and goes for good after a day. */
	tick: protectedProcedure
		.input(z.object({ id: z.uuid(), done: z.boolean() }))
		.mutation(async ({ ctx, input }) => {
			const found = await ctx.db
				.update(s.win)
				.set({ untickedAt: input.done ? null : new Date() })
				.where(
					and(eq(s.win.id, input.id), eq(s.win.userId, ctx.session.user.id)),
				)
				.returning({ id: s.win.id });
			if (!found.length) throw notFound();
		}),

	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(s.win)
				.where(
					and(eq(s.win.id, input.id), eq(s.win.userId, ctx.session.user.id)),
				);
		}),
});
