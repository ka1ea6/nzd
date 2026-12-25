import { protectedProcedure, publicProcedure, router } from "./init.ts";
import { areasRouter } from "./routers/areas.ts";
import { challengesRouter } from "./routers/challenges.ts";
import { habitsRouter } from "./routers/habits.ts";
import { plansRouter } from "./routers/plans.ts";
import { remindersRouter } from "./routers/reminders.ts";
import { sharesRouter } from "./routers/shares.ts";
import { winsRouter } from "./routers/wins.ts";
import { tracked } from "./tracked.ts";

export const appRouter = router({
	health: publicProcedure.query(() => ({ ok: true })),
	me: protectedProcedure.query(({ ctx }) => ctx.session.user),
	/** Everything the signed-in person tracks. */
	tracked: protectedProcedure.query(({ ctx }) =>
		tracked(ctx.db, ctx.session.user.id),
	),
	areas: areasRouter,
	habits: habitsRouter,
	wins: winsRouter,
	plans: plansRouter,
	reminders: remindersRouter,
	shares: sharesRouter,
	challenges: challengesRouter,
});

/** The only thing the web app imports from the API: types, never code. */
export type AppRouter = typeof appRouter;
