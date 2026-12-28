import { type Db, schema as s } from "@nzd/db";
import { TRPCError } from "@trpc/server";
import { and, eq, not, sql } from "drizzle-orm";
import { z } from "zod";
import { env } from "../../env.ts";
import { isPushEndpoint, notify, remindedDevices } from "../../push.ts";
import { protectedProcedure, router } from "../init.ts";
import { clock } from "../shared.ts";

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

const device = z.object({
	endpoint: z.string().max(1000).refine(isPushEndpoint, {
		error: "This browser’s notifications aren’t supported.",
	}),
	p256dh: z.string().min(1).max(200),
	auth: z.string().min(1).max(100),
});

const p = s.pushSubscription;

/**
 * Adds a device, or turns one more thing on for it. News of challenges comes with the reminder, but
 * not the other way round. A shared device follows whoever turned it on last, and forgets what the
 * person before them had on.
 */
async function addDevice(
	db: Db,
	userId: string,
	{ endpoint, ...keys }: z.infer<typeof device>,
	turnOn: "reminder" | "challenges",
) {
	const isTheirs = sql`${p.userId} = excluded.user_id`;
	await db
		.insert(p)
		.values({ userId, endpoint, ...keys, reminder: turnOn === "reminder" })
		.onConflictDoUpdate({
			target: p.endpoint,
			set: {
				userId,
				...keys,
				reminder:
					turnOn === "reminder" ? true : sql`${isTheirs} and ${p.reminder}`,
				challenges:
					turnOn === "challenges"
						? true
						: sql`not (${isTheirs}) or ${p.challenges}`,
			},
		});
}

/** One that shows nothing any more has no reason to be kept. */
const dropIdleDevices = (db: Db, userId: string) =>
	db
		.delete(p)
		.where(and(eq(p.userId, userId), not(p.reminder), not(p.challenges)));

export const remindersRouter = router({
	get: protectedProcedure.query(async ({ ctx }) => {
		const userId = ctx.session.user.id;
		const [found] = await ctx.db
			.select({ time: s.reminder.time })
			.from(s.reminder)
			.where(eq(s.reminder.userId, userId));
		const devices = await ctx.db
			.select({
				endpoint: p.endpoint,
				reminder: p.reminder,
				challenges: p.challenges,
			})
			.from(p)
			.where(eq(p.userId, userId));
		return {
			/** Null when the server has no push keys, so reminders can't be sent. */
			publicKey: env.VAPID_PUBLIC_KEY ?? null,
			/** "20:00", or null when it's off. */
			time: found?.time.slice(0, 5) ?? null,
			/** What each device shows. */
			devices,
		};
	}),

	/** Sets the time and adds this device. */
	turnOn: protectedProcedure
		.input(z.object({ time: clock, timeZone, device }))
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
				await addDevice(tx as unknown as Db, userId, device, "reminder");
			});
		}),

	/** On every device. Those that show news of challenges keep doing that. */
	turnOff: protectedProcedure.mutation(async ({ ctx }) => {
		const userId = ctx.session.user.id;
		await ctx.db.delete(s.reminder).where(eq(s.reminder.userId, userId));
		await ctx.db.update(p).set({ reminder: false }).where(eq(p.userId, userId));
		await dropIdleDevices(ctx.db, userId);
	}),

	/** News of challenges on this device. */
	challengesOn: protectedProcedure
		.input(z.object({ device }))
		.mutation(({ ctx, input }) =>
			addDevice(ctx.db, ctx.session.user.id, input.device, "challenges"),
		),

	challengesOff: protectedProcedure
		.input(z.object({ endpoint: z.string().max(1000) }))
		.mutation(async ({ ctx, input: { endpoint } }) => {
			const userId = ctx.session.user.id;
			await ctx.db
				.update(p)
				.set({ challenges: false })
				.where(and(eq(p.userId, userId), eq(p.endpoint, endpoint)));
			await dropIdleDevices(ctx.db, userId);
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
		const sent = await notify(ctx.db, remindedDevices(ctx.session.user.id), {
			title: "Reminders are working",
			body: "This one only comes on days that are still a zero.",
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
				.select({ endpoint: p.endpoint })
				.from(p)
				.where(remindedDevices(userId))
				.limit(1);
			if (!device)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Turn the reminder on for this device first.",
				});
			// ponytail: kept in memory, so a restart or a deploy loses it. Fine for a test.
			setTimeout(() => {
				notify(ctx.db, remindedDevices(userId), {
					title: text,
					body: "A test from No Zero Days.",
				}).catch((error) => console.error("test push:", error));
			}, minutes * 60_000).unref();
		}),
});
