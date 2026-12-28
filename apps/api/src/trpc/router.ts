import { realEmail } from "../auth.ts";
import { canMail } from "../mail.ts";
import { protectedProcedure, publicProcedure, router } from "./init.ts";
import { areasRouter } from "./routers/areas.ts";
import { challengesRouter } from "./routers/challenges.ts";
import { goalsRouter } from "./routers/goals.ts";
import { habitsRouter } from "./routers/habits.ts";
import { plansRouter } from "./routers/plans.ts";
import { remindersRouter } from "./routers/reminders.ts";
import { setbacksRouter } from "./routers/setbacks.ts";
import { sharesRouter } from "./routers/shares.ts";
import { winsRouter } from "./routers/wins.ts";
import { tracked } from "./tracked.ts";

export const appRouter = router({
	health: publicProcedure.query(() => ({ ok: true })),
	me: protectedProcedure.query(({ ctx: { session } }) => ({
		...session.user,
		email: realEmail(session.user.email),
		/** Whether this site can send mail, and so take an email at all. */
		canMail,
	})),
	/** Everything the signed-in person tracks. */
	tracked: protectedProcedure.query(({ ctx }) =>
		tracked(ctx.db, ctx.session.user.id),
	),
	areas: areasRouter,
	habits: habitsRouter,
	wins: winsRouter,
	setbacks: setbacksRouter,
	plans: plansRouter,
	goals: goalsRouter,
	reminders: remindersRouter,
	shares: sharesRouter,
	challenges: challengesRouter,
});

/** The only thing the web app imports from the API: types, never code. */
export type AppRouter = typeof appRouter;
