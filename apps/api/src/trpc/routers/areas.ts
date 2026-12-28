import { schema as s } from "@nzd/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../init.ts";
import { color, line, newId, notFound, uniqueName } from "../shared.ts";

const fields = z.object({
	name: line(40),
	color,
});

export const areasRouter = router({
	add: protectedProcedure
		.input(fields.extend({ id: newId }))
		.mutation(async ({ ctx, input }) => {
			await uniqueName(
				"an area",
				ctx.db.insert(s.area).values({ userId: ctx.session.user.id, ...input }),
			);
		}),

	update: protectedProcedure
		.input(fields.extend({ id: z.uuid() }))
		.mutation(async ({ ctx, input: { id, ...area } }) => {
			const rows = await uniqueName(
				"an area",
				ctx.db
					.update(s.area)
					.set(area)
					.where(and(eq(s.area.id, id), eq(s.area.userId, ctx.session.user.id)))
					.returning({ id: s.area.id }),
			);
			if (!rows.length) throw notFound();
		}),

	/** Its habits and one-offs stay, without an area. */
	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(s.area)
				.where(
					and(eq(s.area.id, input.id), eq(s.area.userId, ctx.session.user.id)),
				);
		}),
});
