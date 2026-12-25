import { type Db, schema as s } from "@nzd/db";
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { env } from "../../env.ts";
import { isPushEndpoint, notify } from "../../push.ts";
import { protectedProcedure, router } from "../init.ts";

/** Postgres works out everyone's local time in one query, so it has to know the timezone. */
async function assertTimeZone(db: Db, timeZone: string) {
	try {
		await db.execute(sql`select now() at time zone ${timeZone}`);
	} catch {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Your device’s timezone isn’t one we know.",
		});
	}
}

const timeZone = z.string().min(1).max(64);

export const remindersRouter = router({
	get: protectedProcedure.query(async ({ ctx }) => {
		const userId = ctx.session.user.id;
		const [found] = await ctx.db
			.select({ time: s.reminder.time })
			.from(s.reminder)
			.where(eq(s.reminder.userId, userId));
		const devices = await ctx.db
			.select({ endpoint: s.pushSubscription.endpoint })
			.from(s.pushSubscription)
			.where(eq(s.pushSubscription.userId, userId));
		return {
			/** Null when the server has no push keys, so reminders can't be sent. */
			publicKey: env.VAPID_PUBLIC_KEY ?? null,
			/** "20:00", or null when it's off. */
			time: found?.time.slice(0, 5) ?? null,
			endpoints: devices.map((d) => d.endpoint),
		};
	}),

	/** Sets the time and adds this device. */
	turnOn: protectedProcedure
		.input(
			z.object({
				time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time"),
				timeZone,
				device: z.object({
					endpoint: z.string().max(1000).refine(isPushEndpoint, {
						error: "This browser’s notifications aren’t supported.",
					}),
					p256dh: z.string().min(1).max(200),
					auth: z.string().min(1).max(100),
				}),
			}),
		)
		.mutation(async ({ ctx, input: { time, timeZone, device } }) => {
			const userId = ctx.session.user.id;
			await assertTimeZone(ctx.db, timeZone);
			// If the time has already passed today, start tomorrow.
			const now = sql`(now() at time zone ${timeZone})`;
			const lastSent = sql`case when ${now}::time >= ${time}::time then ${now}::date end`;
			const values = { time, timeZone, lastSent };
			await ctx.db.transaction(async (tx) => {
				await tx
					.insert(s.reminder)
					.values({ userId, ...values })
					.onConflictDoUpdate({ target: s.reminder.userId, set: values });
				// A shared device reminds whoever turned it on last.
				await tx
					.insert(s.pushSubscription)
					.values({ userId, ...device })
					.onConflictDoUpdate({
						target: s.pushSubscription.endpoint,
						set: { userId, p256dh: device.p256dh, auth: device.auth },
					});
			});
		}),

	/** On every device. */
	turnOff: protectedProcedure.mutation(async ({ ctx }) => {
		const userId = ctx.session.user.id;
		await ctx.db.delete(s.reminder).where(eq(s.reminder.userId, userId));
		await ctx.db
			.delete(s.pushSubscription)
			.where(eq(s.pushSubscription.userId, userId));
	}),

	/** After travelling. Does nothing without a reminder. */
	moveTo: protectedProcedure
		.input(z.object({ timeZone }))
		.mutation(async ({ ctx, input }) => {
			await assertTimeZone(ctx.db, input.timeZone);
			await ctx.db
				.update(s.reminder)
				.set({ timeZone: input.timeZone })
				.where(eq(s.reminder.userId, ctx.session.user.id));
		}),

	test: protectedProcedure.mutation(async ({ ctx }) => {
		const sent = await notify(ctx.db, ctx.session.user.id, {
			title: "Reminders are working",
			body: "You’ll only hear from us when the day is still a zero.",
		});
		if (!sent)
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "It didn’t go through. Turn the reminder off and on again.",
			});
	}),

	/** Temporary, for trying notifications out on a phone. */
	testLater: protectedProcedure
		.input(
			z.object({
				text: z.string().trim().min(1).max(100),
				minutes: z.int().min(0).max(60),
			}),
		)
		.mutation(async ({ ctx, input: { text, minutes } }) => {
			const userId = ctx.session.user.id;
			const [device] = await ctx.db
				.select({ endpoint: s.pushSubscription.endpoint })
				.from(s.pushSubscription)
				.where(eq(s.pushSubscription.userId, userId))
				.limit(1);
			if (!device)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Turn the reminder on for this device first.",
				});
			// ponytail: kept in memory, so a restart or a deploy loses it. Fine for a test.
			setTimeout(() => {
				notify(ctx.db, userId, {
					title: text,
					body: "A test from No Zero Days.",
				}).catch((error) => console.error("test push:", error));
			}, minutes * 60_000).unref();
		}),
});
