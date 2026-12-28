import { randomUUID } from "node:crypto";
import { type Db, schema as s } from "@nzd/db";
import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, publicProcedure, router } from "../init.ts";
import { assertOwnArea, findPerson, notFound, username } from "../shared.ts";
import { tracked } from "../tracked.ts";
import { ownHabit } from "./habits.ts";

/** What's being shared: one area or one habit. */
const what = z.union([
	z.strictObject({ areaId: z.uuid() }),
	z.strictObject({ habitId: z.uuid() }),
]);

/** The share for one of your own areas or habits, if there is one. */
async function findShare(db: Db, userId: string, input: z.infer<typeof what>) {
	if ("areaId" in input) await assertOwnArea(db, userId, input.areaId);
	else await ownHabit(db, userId, input.habitId);
	const [share] = await db
		.select()
		.from(s.share)
		.where(
			"areaId" in input
				? eq(s.share.areaId, input.areaId)
				: eq(s.share.habitId, input.habitId),
		);
	return share;
}

/** The same, made the first time it's needed. */
async function ownShare(db: Db, userId: string, input: z.infer<typeof what>) {
	const found = await findShare(db, userId, input);
	if (found) return found;
	await db
		.insert(s.share)
		.values({ ...input, userId })
		.onConflictDoNothing();
	const made = await findShare(db, userId, input);
	if (!made) throw notFound();
	return made;
}

/**
 * The share by the secret in a public link or by its own id, if the person looking may see it. The
 * id alone opens nothing: it needs them to be the owner or someone they added.
 */
export async function findShared(db: Db, id: string, me: string | undefined) {
	const [share] = await db
		.select()
		.from(s.share)
		.where(or(eq(s.share.id, id), eq(s.share.link, id)));
	if (!share) throw notFound();
	const isMine = me === share.userId;
	const [person] = me
		? await db
				.select()
				.from(s.sharePerson)
				.where(
					and(
						eq(s.sharePerson.shareId, share.id),
						eq(s.sharePerson.userId, me),
					),
				)
		: [];
	if (share.link !== id && !isMine && !person) throw notFound();
	return { share, isMine, person };
}

export const sharesRouter = router({
	get: protectedProcedure.input(what).query(async ({ ctx, input }) => {
		const share = await findShare(ctx.db, ctx.session.user.id, input);
		if (!share) return { link: null, people: [] };
		const people = await ctx.db
			.select({ username: s.user.name })
			.from(s.sharePerson)
			.innerJoin(s.user, eq(s.user.id, s.sharePerson.userId))
			.where(eq(s.sharePerson.shareId, share.id))
			.orderBy(asc(s.sharePerson.createdAt));
		return { link: share.link, people: people.map((p) => p.username) };
	}),

	/** Turning the link off kills it for good: the next one is different. */
	setLink: protectedProcedure
		.input(z.object({ what, on: z.boolean() }))
		.mutation(async ({ ctx, input }) => {
			const share = await ownShare(ctx.db, ctx.session.user.id, input.what);
			if (input.on === !!share.link) return;
			await ctx.db
				.update(s.share)
				.set({ link: input.on ? randomUUID() : null })
				.where(eq(s.share.id, share.id));
		}),

	addPerson: protectedProcedure
		.input(z.object({ what, username }))
		.mutation(async ({ ctx, input }) => {
			const me = ctx.session.user.id;
			const share = await ownShare(ctx.db, me, input.what);
			const userId = await findPerson(ctx.db, input.username, me);
			await ctx.db
				.insert(s.sharePerson)
				.values({ shareId: share.id, userId })
				.onConflictDoNothing();
		}),

	removePerson: protectedProcedure
		.input(z.object({ what, username }))
		.mutation(async ({ ctx, input }) => {
			const me = ctx.session.user.id;
			const share = await ownShare(ctx.db, me, input.what);
			const userId = await findPerson(ctx.db, input.username, me);
			await ctx.db
				.delete(s.sharePerson)
				.where(
					and(
						eq(s.sharePerson.shareId, share.id),
						eq(s.sharePerson.userId, userId),
					),
				);
		}),

	/** Takes something others shared with you off your list. */
	leave: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(s.sharePerson)
				.where(
					and(
						eq(s.sharePerson.shareId, input.id),
						eq(s.sharePerson.userId, ctx.session.user.id),
					),
				);
		}),

	/** What you share, and what others share with you. */
	list: protectedProcedure.query(async ({ ctx }) => {
		const me = ctx.session.user.id;
		const rows = await ctx.db
			.select({
				id: s.share.id,
				userId: s.share.userId,
				owner: s.user.name,
				areaId: s.share.areaId,
				habitId: s.share.habitId,
				link: s.share.link,
				areaName: s.area.name,
				habitName: s.habit.name,
				color: s.area.color,
			})
			.from(s.share)
			.innerJoin(s.user, eq(s.user.id, s.share.userId))
			.leftJoin(s.habit, eq(s.habit.id, s.share.habitId))
			// A shared habit has its area's colour.
			.leftJoin(
				s.area,
				or(eq(s.area.id, s.share.areaId), eq(s.area.id, s.habit.areaId)),
			)
			.where(
				or(
					eq(s.share.userId, me),
					inArray(
						s.share.id,
						ctx.db
							.select({ id: s.sharePerson.shareId })
							.from(s.sharePerson)
							.where(eq(s.sharePerson.userId, me)),
					),
				),
			)
			.orderBy(desc(s.share.createdAt));
		const people = await ctx.db
			.select({ shareId: s.sharePerson.shareId, username: s.user.name })
			.from(s.sharePerson)
			.innerJoin(s.share, eq(s.share.id, s.sharePerson.shareId))
			.innerJoin(s.user, eq(s.user.id, s.sharePerson.userId))
			.where(eq(s.share.userId, me))
			.orderBy(asc(s.sharePerson.createdAt));

		const about = (row: (typeof rows)[number]) => ({
			id: row.id,
			name: row.habitName ?? row.areaName ?? "",
			color: row.color,
		});
		return {
			mine: rows
				.filter((row) => row.userId === me)
				.map((row) => ({
					...about(row),
					areaId: row.areaId,
					habitId: row.habitId,
					isPublic: row.link !== null,
					people: people
						.filter((p) => p.shareId === row.id)
						.map((p) => p.username),
				}))
				.filter((row) => row.isPublic || row.people.length),
			withMe: rows
				.filter((row) => row.userId !== me)
				.map((row) => ({ ...about(row), owner: row.owner })),
		};
	}),

	/** What the person looking may see. */
	view: publicProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input: { id } }) => {
			const { share, isMine, person } = await findShared(
				ctx.db,
				id,
				ctx.session?.user.id,
			);
			const [owner] = await ctx.db
				.select({ name: s.user.name })
				.from(s.user)
				.where(eq(s.user.id, share.userId));
			// ponytail: reads the owner's whole history to show part of it. Filter in SQL if that's slow.
			const all = await tracked(ctx.db, share.userId);
			const habits = all.habits
				.filter((h) =>
					share.habitId ? h.id === share.habitId : h.areaId === share.areaId,
				)
				// Notes and how long it took are private, always.
				.map((h) => ({ ...h, notes: {}, minutes: {} }));
			const areaId = share.areaId ?? habits[0]?.areaId;
			const area = all.areas.find((a) => a.id === areaId);
			return {
				/** Set when they were added by name, so they can take it off their list. */
				id: person ? share.id : null,
				isMine,
				owner: owner?.name ?? "",
				isArea: share.areaId !== null,
				color: area?.color ?? null,
				// Setbacks are private, so they aren't in here at all.
				data: {
					// A shared habit doesn't give away the name of the area it's in.
					areas: area && share.areaId ? [area] : [],
					habits,
					wins: share.areaId
						? all.wins
								.filter((w) => w.areaId === share.areaId)
								// Notes, how long it took and what time it was are their own business.
								.map(({ loggedAt: _, note: __, minutes: ___, ...w }) => w)
						: [],
				},
			};
		}),
});
