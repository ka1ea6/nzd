import { type Db, schema as s } from "@nzd/db";
import { eq, inArray, or } from "drizzle-orm";
import { Server } from "socket.io";
import { z } from "zod";

/** A challenge or a share by its id, a person by theirs, or what's open to everyone. */
export type Topic = string;
export const OPEN: Topic = "open";

/**
 * Every page that's open, in a room for each topic it wants to hear about. See live.ts.
 * ponytail: in memory, so only for one API process. With more, add @socket.io/postgres-adapter.
 */
export const io = new Server({ serveClient: false });

/** Only for changes nobody else can ever see. */
const PRIVATE =
	/^(reminders\.|setbacks\.|plans\.(?!done|tick)|goals\.(?!reach)|habits\.note$|challenges\.mute$)/;

const uuid = z.uuid().optional().catch(undefined);
/** What any change's input can say about what it touches. It hasn't been checked yet. */
const about = z
	.object({
		id: uuid,
		areaId: uuid,
		open: z.boolean().optional().catch(undefined),
		what: z.object({ areaId: uuid, habitId: uuid }).optional().catch(undefined),
	})
	.catch({});

const defined = (ids: (string | null | undefined)[]) =>
	ids.filter((id) => typeof id === "string");

async function touchedChallenge(
	db: Db,
	change: string,
	{ id, open }: z.infer<typeof about>,
): Promise<Topic[]> {
	// A new one has no id yet, and nobody else is in it.
	if (!id) return open ? [OPEN] : [];
	const c = s.challenge;
	const p = s.challengePost;
	const [found] = await db
		.select({ id: c.id, userId: c.userId, open: c.open })
		.from(c)
		.where(
			change === "removePost"
				? inArray(
						c.id,
						db.select({ id: p.challengeId }).from(p).where(eq(p.id, id)),
					)
				: eq(c.id, id),
		);
	if (!found) return [];
	// Notes only show on the challenge's own page.
	if (change === "post" || change === "removePost") return [found.id];
	const people = await Promise.all(
		[s.challengeMember, s.challengeInvite].map((table) =>
			db
				.select({ id: table.userId })
				.from(table)
				.where(eq(table.challengeId, found.id)),
		),
	);
	return [
		found.id,
		found.userId,
		...people.flat().map((person) => person.id),
		...(found.open ? [OPEN] : []),
	];
}

/** The area something is in, for changes that only name the thing. */
async function areaOf(db: Db, kind: string, id: string) {
	if (kind === "goals")
		return db
			.select({ areaId: s.goal.areaId })
			.from(s.milestone)
			.innerJoin(s.goal, eq(s.goal.id, s.milestone.goalId))
			.where(eq(s.milestone.id, id));
	const table =
		kind === "habits"
			? s.habit
			: kind === "wins"
				? s.win
				: kind === "plans"
					? s.plan
					: null;
	return table
		? db.select({ areaId: table.areaId }).from(table).where(eq(table.id, id))
		: [];
}

/** Who and what a change to someone's own things shows up for, as it stands right now. */
async function touched(db: Db, path: string, input: unknown): Promise<Topic[]> {
	if (PRIVATE.test(path)) return [];
	const [kind = "", change = ""] = path.split(".");
	const named = about.parse(input);
	if (kind === "challenges") return touchedChallenge(db, change, named);

	const { id, areaId, what } = named;
	const ownId = (of: string) => (kind === of ? id : undefined);
	const [thing] = id ? await areaOf(db, kind, id) : [];
	const habits = defined([ownId("habits"), what?.habitId]);
	const areas = defined([ownId("areas"), areaId, what?.areaId, thing?.areaId]);
	const m = s.challengeMember;
	const [shares, challenges] = await Promise.all([
		db
			.select({ id: s.share.id, userId: s.share.userId })
			.from(s.share)
			.where(
				or(
					inArray(s.share.id, defined([ownId("shares")])),
					inArray(s.share.areaId, areas),
					inArray(s.share.habitId, habits),
				),
			),
		db.select({ id: m.challengeId }).from(m).where(inArray(m.habitId, habits)),
	]);
	const topics = [...shares, ...challenges].map((one) => one.id);
	// The lists of what's shared only show names, colours and people.
	if (
		!["shares", "areas"].includes(kind) &&
		!["habits.update", "habits.remove"].includes(path)
	)
		return topics;
	const people = await db
		.select({ id: s.sharePerson.userId })
		.from(s.sharePerson)
		.where(
			inArray(
				s.sharePerson.shareId,
				shares.map((share) => share.id),
			),
		);
	return [
		...topics,
		...shares.map((share) => share.userId),
		...people.map((person) => person.id),
	];
}

/**
 * Call before a change, and what it returns after: together they catch whoever was just added and
 * whoever was just taken out. The message only says that something changed. Each page then loads it
 * again, which is where what they may see is checked.
 */
export async function announcer(db: Db, path: string, input: unknown) {
	const look = () =>
		// The change itself matters more than others hearing of it.
		touched(db, path, input).catch((error) => {
			console.error(`Live ${path}:`, error);
			return [];
		});
	const pages = io.sockets.sockets;
	const before = pages.size ? await look() : [];
	return async () => {
		if (!pages.size) return;
		const topics = new Set([...before, ...(await look())]);
		// To no rooms would mean to everyone.
		if (topics.size) io.to([...topics]).emit("changed");
	};
}
