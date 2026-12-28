import { type Db, schema as s } from "@nzd/db";
import {
	challengeDays,
	challengeTotal,
	daysBetween,
	type Entries,
	KINDS,
	MAX_DURATION,
	MAX_PICTURES,
	MAX_TARGET,
} from "@nzd/db/rules";
import { TRPCError } from "@trpc/server";
import {
	and,
	asc,
	between,
	desc,
	eq,
	exists,
	gte,
	inArray,
	isNull,
	ne,
	or,
	sql,
} from "drizzle-orm";
import { z } from "zod";
import { tellChallenge, tooOften } from "../../push.ts";
import { protectedProcedure, publicProcedure, router } from "../init.ts";
import {
	anyDay,
	color,
	findPerson,
	line,
	notFound,
	pastDay,
	username,
} from "../shared.ts";
import { addHabit, ownHabit } from "./habits.ts";

const fields = z
	.object({
		name: line(60),
		about: z.string().trim().max(300),
		color,
		kind: z.enum(KINDS),
		target: z.number().int().min(0),
		period: z.enum(["day", "week"]),
		startsOn: anyDay,
		endsOn: anyDay,
		open: z.boolean(),
	})
	.superRefine((c, ctx) => {
		const issue = (path: string, message: string) =>
			ctx.addIssue({ code: "custom", path: [path], message });
		const max = MAX_TARGET[c.period];
		if (c.kind === "keep" && (c.target < 1 || c.target > max))
			issue("target", `Use a number from 1 to ${max}`);
		if (c.kind === "stop" && (c.target !== 0 || c.period !== "day"))
			issue("target", "A challenge to stop something means not at all");
		const days = daysBetween(c.startsOn, c.endsOn) + 1;
		if (days < 1 || days > MAX_DURATION)
			issue("endsOn", `Use 1 to ${MAX_DURATION} days`);
	});

const refuse = (message: string) =>
	new TRPCError({ code: "BAD_REQUEST", message });

/** The challenge, if this person (or a visitor without an account) may see it. */
export async function visible(db: Db, id: string, me: string | undefined) {
	const [found] = await db
		.select()
		.from(s.challenge)
		.where(eq(s.challenge.id, id));
	if (!found) throw notFound();
	const one = (table: typeof s.challengeMember | typeof s.challengeInvite) =>
		me
			? db
					.select({ id: table.challengeId })
					.from(table)
					.where(and(eq(table.challengeId, id), eq(table.userId, me)))
			: [];
	const [[member], [invite]] = await Promise.all([
		one(s.challengeMember),
		one(s.challengeInvite),
	]);
	const isMine = found.userId === me;
	if (!found.open && !isMine && !member && !invite) throw notFound();
	return { challenge: found, isMine, joined: !!member };
}

async function ownChallenge(db: Db, id: string, me: string) {
	const { challenge, isMine } = await visible(db, id, me);
	if (!isMine) throw notFound();
	return challenge;
}

/** Throws unless this person may see the picture. One that hasn't been shared yet is nobody's to see. */
export async function assertPicture(
	db: Db,
	id: string,
	me: string | undefined,
) {
	const [found] = await db
		.select({ challengeId: s.challengePost.challengeId })
		.from(s.picture)
		.innerJoin(s.challengePost, eq(s.challengePost.id, s.picture.postId))
		.where(eq(s.picture.id, id));
	if (!found) throw notFound();
	await visible(db, found.challengeId, me);
}

/** Ends someone's part in it, invite included. Returns what that was, if they were in. */
async function drop(db: Db, challengeId: string, userId: string) {
	const mine = (table: typeof s.challengeMember | typeof s.challengeInvite) =>
		and(eq(table.challengeId, challengeId), eq(table.userId, userId));
	const [member] = await db
		.delete(s.challengeMember)
		.where(mine(s.challengeMember))
		.returning({ muted: s.challengeMember.muted });
	await db.delete(s.challengeInvite).where(mine(s.challengeInvite));
	return member;
}

/** Throws unless it's their own habit and it can be ticked for what the challenge asks. */
async function assertFits(
	db: Db,
	me: string,
	{
		kind,
		target,
		period,
	}: Pick<typeof s.challenge.$inferSelect, "kind" | "target" | "period">,
	habitId: string,
) {
	const habit = await ownHabit(db, me, habitId);
	if (habit.archivedAt || habit.kind !== kind)
		throw refuse("That habit doesn’t fit this challenge.");
	// A plain tick can never reach "3 times a day".
	if (
		period === "day" &&
		target > 1 &&
		(habit.period !== "day" || habit.target < 2)
	)
		throw refuse("That habit is only ticked once a day.");
}

/** Puts someone in, tracking it with one of their habits, or with a new one named after the challenge. */
async function enter(
	db: Db,
	me: string,
	{
		id,
		kind,
		target,
		period,
		name,
	}: Pick<
		typeof s.challenge.$inferSelect,
		"id" | "kind" | "target" | "period" | "name"
	>,
	{ habitId, today }: { habitId: string | null; today: string },
) {
	if (habitId) await assertFits(db, me, { kind, target, period }, habitId);
	await db
		.insert(s.challengeMember)
		.values({
			challengeId: id,
			userId: me,
			habitId:
				habitId ??
				(await addHabit(db, me, {
					name,
					areaId: null,
					kind,
					target,
					period,
					weight: 1,
					since: kind === "keep" ? null : today,
				})),
		})
		.onConflictDoNothing();
}

/** What someone tracks a challenge with. Null makes a new habit. */
const entry = z.object({ habitId: z.uuid().nullable(), today: pastDay });

export const challengesRouter = router({
	/** Yours, the ones you're in or invited to, and those open to everyone that aren't over. */
	list: protectedProcedure
		.input(z.object({ today: pastDay }))
		.query(async ({ ctx, input }) => {
			const me = ctx.session.user.id;
			const c = s.challenge;
			const mine = (
				table: typeof s.challengeMember | typeof s.challengeInvite,
			) =>
				exists(
					ctx.db
						.select({ one: sql`1` })
						.from(table)
						.where(and(eq(table.challengeId, c.id), eq(table.userId, me))),
				);
			const joined = mine(s.challengeMember);
			const invited = mine(s.challengeInvite);
			return ctx.db
				.select({
					id: c.id,
					name: c.name,
					color: c.color,
					kind: c.kind,
					target: c.target,
					period: c.period,
					startsOn: c.startsOn,
					endsOn: c.endsOn,
					open: c.open,
					creator: s.user.name,
					isMine: sql<boolean>`${c.userId} = ${me}`,
					joined: sql<boolean>`${joined}`,
					invited: sql<boolean>`${invited}`,
					/** What you track it with, if you're in. */
					habitId: s.challengeMember.habitId,
					people: ctx.db.$count(
						s.challengeMember,
						eq(s.challengeMember.challengeId, c.id),
					),
				})
				.from(c)
				.innerJoin(s.user, eq(s.user.id, c.userId))
				.leftJoin(
					s.challengeMember,
					and(
						eq(s.challengeMember.challengeId, c.id),
						eq(s.challengeMember.userId, me),
					),
				)
				.where(
					or(
						eq(c.userId, me),
						joined,
						invited,
						and(c.open, gte(c.endsOn, input.today)),
					),
				)
				.orderBy(desc(joined), desc(c.createdAt))
				.limit(200); // ponytail: no paging or search until there are that many
		}),

	/** One challenge with everyone in it. Who did what outside its dates stays private. */
	get: publicProcedure
		.input(z.object({ id: z.uuid(), today: pastDay }))
		.query(async ({ ctx, input: { id, today } }) => {
			const me = ctx.session?.user.id;
			const { challenge, isMine, joined } = await visible(ctx.db, id, me);
			const { userId: creatorId, createdAt: _, ...about } = challenge;
			const m = s.challengeMember;
			const p = s.challengePost;
			const [creator, members, invites, posts] = await Promise.all([
				ctx.db
					.select({ name: s.user.name })
					.from(s.user)
					.where(eq(s.user.id, creatorId)),
				ctx.db
					.select({
						userId: m.userId,
						username: s.user.name,
						habitId: m.habitId,
						muted: m.muted,
						since: s.habit.since,
					})
					.from(m)
					.innerJoin(s.user, eq(s.user.id, m.userId))
					.innerJoin(s.habit, eq(s.habit.id, m.habitId))
					.where(eq(m.challengeId, id))
					.orderBy(asc(m.joinedAt)),
				isMine
					? ctx.db
							.select({ userId: s.user.id, username: s.user.name })
							.from(s.challengeInvite)
							.innerJoin(s.user, eq(s.user.id, s.challengeInvite.userId))
							.where(eq(s.challengeInvite.challengeId, id))
							.orderBy(asc(s.challengeInvite.createdAt))
					: [],
				ctx.db
					.select({
						id: p.id,
						username: s.user.name,
						isMe: sql<boolean>`${p.userId} = ${me ?? ""}`,
						day: p.day,
						note: p.note,
						pictures: sql<
							string[]
						>`array(select ${s.picture.id} from ${s.picture} where ${s.picture.postId} = ${p.id} order by ${s.picture.createdAt})`,
					})
					.from(p)
					.innerJoin(s.user, eq(s.user.id, p.userId))
					.where(eq(p.challengeId, id))
					.orderBy(desc(p.createdAt))
					.limit(60), // ponytail: only the latest, add paging if people miss the rest
			]);
			const e = s.habitEntry;
			const entries = new Map<string, Entries>();
			if (members.length)
				for (const { habitId, day, count } of await ctx.db
					.select({ habitId: e.habitId, day: e.day, count: e.count })
					.from(e)
					.where(
						and(
							inArray(
								e.habitId,
								members.map((member) => member.habitId),
							),
							between(e.day, challenge.startsOn, challenge.endsOn),
						),
					)) {
					const days = entries.get(habitId) ?? {};
					days[day] = count;
					entries.set(habitId, days);
				}
			const inIt = new Set(members.map((member) => member.userId));
			return {
				...about,
				creator: creator[0]?.name ?? "",
				isMine,
				joined,
				/** What you track it with, if you're in. Nobody else's is given away. */
				habitId: members.find((m) => m.userId === me)?.habitId ?? null,
				/** Whether you muted it. Nobody else is told. */
				muted: members.find((m) => m.userId === me)?.muted ?? false,
				total: challengeTotal(challenge),
				/** The highest score first; whoever joined earlier goes first on a tie. */
				members: members
					.map(({ userId, username, habitId, since }) => ({
						username,
						isMe: userId === me,
						days: challengeDays(
							challenge,
							{ since, entries: entries.get(habitId) ?? {} },
							today,
						),
					}))
					.sort((a, b) => b.days.length - a.days.length),
				/** Notes and pictures, the newest first. */
				posts,
				/** Asked but not in yet. Only the person who made it sees this. */
				invited: invites
					.filter((invite) => !inIt.has(invite.userId))
					.map((invite) => invite.username),
			};
		}),

	/** Whoever starts one is in it from the start. */
	create: protectedProcedure
		.input(z.intersection(fields, entry))
		.mutation(async ({ ctx, input: { habitId, today, ...values } }) => {
			const me = ctx.session.user.id;
			return ctx.db.transaction(async (tx) => {
				const [added] = await tx
					.insert(s.challenge)
					.values({ ...values, userId: me })
					.returning();
				if (!added) throw notFound();
				await enter(tx as unknown as Db, me, added, { habitId, today });
				return { id: added.id };
			});
		}),

	/** Everyone's habits, scores and history stay theirs; only the challenge goes. */
	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const me = ctx.session.user.id;
			const challenge = await ownChallenge(ctx.db, input.id, me);
			const m = s.challengeMember;
			// They're gone along with it.
			const others = await ctx.db
				.select({ id: m.userId })
				.from(m)
				.where(
					and(
						eq(m.challengeId, input.id),
						eq(m.muted, false),
						ne(m.userId, me),
					),
				);
			await ctx.db.delete(s.challenge).where(eq(s.challenge.id, input.id));
			void tellChallenge(
				ctx.db,
				me,
				challenge,
				(who) => `${who} deleted this challenge.`,
				{ to: others.map((other) => other.id), path: "/app/challenges" },
			);
		}),

	join: protectedProcedure
		.input(entry.extend({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const me = ctx.session.user.id;
			const { challenge, joined } = await visible(ctx.db, input.id, me);
			if (joined) return;
			if (challenge.endsOn < input.today)
				throw refuse("This challenge is over.");
			await ctx.db.transaction((tx) =>
				enter(tx as unknown as Db, me, challenge, input),
			);
			if (!tooOften("join", me, input.id))
				void tellChallenge(ctx.db, me, challenge, (who) => `${who} joined.`);
		}),

	/** Tracks it with another of your habits from now on. The score is then what's logged on that one. */
	trackWith: protectedProcedure
		.input(z.object({ id: z.uuid(), habitId: z.uuid(), today: pastDay }))
		.mutation(async ({ ctx, input: { id, habitId, today } }) => {
			const me = ctx.session.user.id;
			const { challenge, joined } = await visible(ctx.db, id, me);
			if (!joined) throw refuse("Join the challenge first.");
			// That would change how it ended.
			if (challenge.endsOn < today) throw refuse("This challenge is over.");
			await assertFits(ctx.db, me, challenge, habitId);
			const m = s.challengeMember;
			await ctx.db
				.update(m)
				.set({ habitId })
				.where(and(eq(m.challengeId, id), eq(m.userId, me)));
		}),

	/** The habit stays, with everything logged for it. */
	leave: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const me = ctx.session.user.id;
			const member = await drop(ctx.db, input.id, me);
			if (!member || tooOften("leave", me, input.id)) return;
			const [challenge] = await ctx.db
				.select()
				.from(s.challenge)
				.where(eq(s.challenge.id, input.id));
			if (challenge)
				void tellChallenge(ctx.db, me, challenge, (who) => `${who} left.`);
		}),

	/** No more notifications about this one, on any device, or have them back. */
	mute: protectedProcedure
		.input(z.object({ id: z.uuid(), muted: z.boolean() }))
		.mutation(async ({ ctx, input: { id, muted } }) => {
			const m = s.challengeMember;
			const [found] = await ctx.db
				.update(m)
				.set({ muted })
				.where(and(eq(m.challengeId, id), eq(m.userId, ctx.session.user.id)))
				.returning({ muted: m.muted });
			if (!found) throw notFound();
		}),

	/** A note, pictures or both, for everyone who can see the challenge. */
	post: protectedProcedure
		.input(
			z.object({
				id: z.uuid(),
				today: pastDay,
				note: z.string().trim().max(500),
				/** Uploaded already, see pictures.ts. */
				pictures: z.array(z.uuid()).max(MAX_PICTURES),
			}),
		)
		.mutation(async ({ ctx, input: { id, today, note, pictures } }) => {
			const me = ctx.session.user.id;
			const { challenge, joined } = await visible(ctx.db, id, me);
			if (!joined) throw refuse("Join the challenge first.");
			if (today < challenge.startsOn || today > challenge.endsOn)
				throw refuse("This challenge isn’t running.");
			if (!note && !pictures.length)
				throw refuse("Add a note or a picture first.");
			const p = s.challengePost;
			const recent = await ctx.db.$count(
				p,
				and(eq(p.userId, me), gte(p.createdAt, sql`now() - interval '1 day'`)),
			);
			if (recent >= 20) throw refuse("That’s 20 in a day. Add more tomorrow.");
			await ctx.db.transaction(async (tx) => {
				const [added] = await tx
					.insert(p)
					.values({ challengeId: id, userId: me, day: today, note })
					.returning({ id: p.id });
				if (!added) throw notFound();
				if (!pictures.length) return;
				const used = await tx
					.update(s.picture)
					.set({ postId: added.id })
					.where(
						and(
							inArray(s.picture.id, pictures),
							eq(s.picture.userId, me),
							isNull(s.picture.postId),
						),
					)
					.returning({ id: s.picture.id });
				if (used.length !== new Set(pictures).size)
					throw refuse("A picture is missing. Add it again.");
			});
			void tellChallenge(ctx.db, me, challenge, (who) =>
				note
					? `${who}: ${note}`
					: `${who} added ${pictures.length === 1 ? "a picture" : `${pictures.length} pictures`}.`,
			);
		}),

	/** Your own, or anyone's in a challenge you made. */
	removePost: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const me = ctx.session.user.id;
			const p = s.challengePost;
			const gone = await ctx.db
				.delete(p)
				.where(
					and(
						eq(p.id, input.id),
						or(
							eq(p.userId, me),
							inArray(
								p.challengeId,
								ctx.db
									.select({ id: s.challenge.id })
									.from(s.challenge)
									.where(eq(s.challenge.userId, me)),
							),
						),
					),
				)
				.returning({ id: p.id });
			if (!gone.length) throw notFound();
		}),

	invite: protectedProcedure
		.input(z.object({ id: z.uuid(), username }))
		.mutation(async ({ ctx, input }) => {
			const me = ctx.session.user.id;
			const challenge = await ownChallenge(ctx.db, input.id, me);
			const userId = await findPerson(ctx.db, input.username, me);
			const [added] = await ctx.db
				.insert(s.challengeInvite)
				.values({ challengeId: input.id, userId })
				.onConflictDoNothing()
				.returning({ userId: s.challengeInvite.userId });
			if (!added || tooOften("invite", me, userId)) return;
			const { joined } = await visible(ctx.db, input.id, userId);
			if (!joined)
				void tellChallenge(
					ctx.db,
					me,
					challenge,
					(who) => `${who} invited you.`,
					{ to: [userId] },
				);
		}),

	/** Takes back an invite, or takes them off the leaderboard. They keep their habit. */
	removePerson: protectedProcedure
		.input(z.object({ id: z.uuid(), username }))
		.mutation(async ({ ctx, input }) => {
			const me = ctx.session.user.id;
			const challenge = await ownChallenge(ctx.db, input.id, me);
			const userId = await findPerson(ctx.db, input.username, me);
			const member = await drop(ctx.db, input.id, userId);
			if (member && !member.muted && !tooOften("out", me, userId))
				void tellChallenge(
					ctx.db,
					me,
					challenge,
					(who) => `${who} took you out.`,
					{ to: [userId], path: "/app/challenges" },
				);
		}),
});
