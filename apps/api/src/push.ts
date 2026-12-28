import { type Db, schema as s } from "@nzd/db";
import { addDays, dayIn, planDay } from "@nzd/db/rules";
import { and, asc, eq, inArray, isNull, ne, type SQL, sql } from "drizzle-orm";
import webpush, { WebPushError } from "web-push";
import { env } from "./env.ts";

type Message = {
	title: string;
	body: string;
	/** What a tap opens, if it isn't Today. */
	path?: string;
};
const HOUR = 60 * 60;
type Subscription = typeof s.pushSubscription.$inferSelect;
type Send = (to: Subscription, message: Message) => Promise<unknown>;

/** The push services browsers use. The API posts to these urls, so it can't take just any. */
const PUSH_HOSTS =
	/(^|\.)(googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

export function isPushEndpoint(endpoint: string) {
	if (!URL.canParse(endpoint)) return false;
	const { protocol, hostname, port } = new URL(endpoint);
	return protocol === "https:" && port === "" && PUSH_HOSTS.test(hostname);
}

const webPush: Send = ({ endpoint, p256dh, auth }, message) =>
	webpush.sendNotification(
		{ endpoint, keys: { p256dh, auth } },
		JSON.stringify(message),
		{
			vapidDetails: {
				// Push services want a contact url, and won't take http://localhost.
				subject:
					env.WEB_ORIGINS.find((origin) => origin.startsWith("https:")) ??
					"https://nzd.invalid",
				publicKey: env.VAPID_PUBLIC_KEY ?? "",
				privateKey: env.VAPID_PRIVATE_KEY ?? "",
			},
			// A phone that's off until morning shouldn't hear that yesterday was a zero.
			TTL: message.path ? 24 * HOUR : 3 * HOUR,
			timeout: 10_000,
		},
	);

const p = s.pushSubscription;

/** The devices someone turned the evening reminder on for. */
export const remindedDevices = (userId: string) =>
	and(eq(p.userId, userId), p.reminder);

/** Sends to every device that matches. Returns how many it reached. */
export async function notify(
	db: Db,
	to: SQL | undefined,
	message: Message,
	send: Send = webPush,
) {
	// Never everyone.
	if (!to) return 0;
	const devices = await db.select().from(p).where(to);
	const sent = await Promise.all(
		devices.map(async (device) => {
			try {
				await send(device, message);
				return true;
			} catch (error) {
				// The browser unsubscribed or was uninstalled.
				if (
					error instanceof WebPushError &&
					(error.statusCode === 404 || error.statusCode === 410)
				)
					await db.delete(p).where(eq(p.endpoint, device.endpoint));
				else console.error("push:", error);
				return false;
			}
		}),
	);
	return sent.filter(Boolean).length;
}

/** How often each thing was said this hour. */
const said = new Map<string, number>();
setInterval(() => said.clear(), HOUR * 1000).unref();

/** So nobody can flood someone by joining and leaving, or inviting them, over and over. */
export function tooOften(...about: string[]) {
	const key = about.join(" ");
	const times = (said.get(key) ?? 0) + 1;
	said.set(key, times);
	return times > 3;
}

/**
 * Tells people what someone did in a challenge: everyone else in it who hasn't muted it, unless it
 * says who. Call it once the change is saved, without waiting: it never fails.
 * ponytail: sends to everyone at once, needs a queue if challenges get thousands of people
 */
export async function tellChallenge(
	db: Db,
	me: string,
	{
		id,
		name,
		endsOn,
	}: Pick<typeof s.challenge.$inferSelect, "id" | "name" | "endsOn">,
	say: (who: string) => string,
	{ to, path = `/challenges/${id}` }: { to?: string[]; path?: string } = {},
) {
	// Nobody needs to hear of one that's over, wherever they are.
	if (endsOn < addDays(dayIn("UTC"), -1)) return;
	const m = s.challengeMember;
	try {
		const [who] = await db
			.select({ name: s.user.name })
			.from(s.user)
			.where(eq(s.user.id, me));
		const people =
			to ??
			db
				.select({ id: m.userId })
				.from(m)
				.where(
					and(eq(m.challengeId, id), eq(m.muted, false), ne(m.userId, me)),
				);
		await notify(db, and(p.challenges, inArray(p.userId, people)), {
			title: name,
			body: say(who?.name ?? "Someone"),
			path,
		});
	} catch (error) {
		console.error("challenge push:", error);
	}
}

/**
 * Reminds everyone whose time has come and whose day, where they are, is still a zero. The update
 * claims each one as it finds it, so nobody hears twice even with several API instances.
 */
export async function remindZeroDays(db: Db, send?: Send) {
	const { reminder: r, habit, habitEntry, win } = s;
	const now = sql`(now() at time zone ${r.timeZone})`;
	const claimed = await db
		.update(r)
		.set({ lastSent: sql`${now}::date` })
		.where(
			sql`${now}::time >= ${r.time}
				and ${r.lastSent} is distinct from ${now}::date
				and not exists (select 1 from ${win} where ${win.userId} = ${r.userId} and ${win.day} = ${now}::date and ${win.untickedAt} is null)
				and not exists (
					select 1 from ${habitEntry} join ${habit} on ${habit.id} = ${habitEntry.habitId}
					where ${habit.userId} = ${r.userId} and ${habit.kind} = 'keep' and ${habitEntry.day} = ${now}::date
				)`,
		)
		.returning({ userId: r.userId, today: r.lastSent });
	await Promise.all(
		claimed.map(async ({ userId, today }) => {
			const plans = await db
				.select()
				.from(s.plan)
				.where(and(eq(s.plan.userId, userId), isNull(s.plan.winId)))
				.orderBy(asc(s.plan.createdAt));
			const steps = await db
				.select({ text: s.planStep.text, day: s.planStep.day })
				.from(s.planStep)
				.innerJoin(s.plan, eq(s.plan.id, s.planStep.planId))
				.where(
					and(
						eq(s.plan.userId, userId),
						isNull(s.plan.winId),
						isNull(s.planStep.winId),
						isNull(s.planStep.doneOn),
					),
				);
			// Today's first, then whatever was left from the days before.
			const [plan] = plans
				.map(({ text, ...p }) => ({ text, day: planDay(p, today ?? "") }))
				.concat(steps.flatMap(({ text, day }) => (day ? { text, day } : [])))
				.filter((p) => p.day <= (today ?? ""))
				.sort((a, b) => b.day.localeCompare(a.day));
			await notify(
				db,
				remindedDevices(userId),
				{
					title: "Today is still a zero",
					body: plan
						? `You planned “${plan.text}”. That’s enough to make today count.`
						: "One step forward and today counts.",
				},
				send,
			);
		}),
	);
	return claimed.map((c) => c.userId);
}

export function watchZeroDays(db: Db) {
	setInterval(() => {
		remindZeroDays(db).catch((error) => console.error("reminders:", error));
	}, 60_000).unref();
}
