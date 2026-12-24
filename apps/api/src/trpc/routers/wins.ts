import { schema as s } from "@nzd/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../init.ts";
import { assertOwnArea, line, pastDay } from "../shared.ts";

export const winsRouter = router({
	add: protectedProcedure
		.input(
			z.object({ areaId: z.uuid().nullable(), day: pastDay, text: line(200) }),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			await assertOwnArea(ctx.db, userId, input.areaId);
			await ctx.db.insert(s.win).values({ ...input, userId });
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
