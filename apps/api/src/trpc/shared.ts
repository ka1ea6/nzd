import { type Db, schema as s } from "@nzd/db";
import {
	addDays,
	COLORS,
	CUSTOM_COLOR,
	dayIn,
	FIRST_DAY,
	isDay,
	MAX_MINUTES,
} from "@nzd/db/rules";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

/** Trims and folds runs of spaces, so "Read " and "Read" are the same habit. */
export const line = (max: number) =>
	z
		.string()
		.transform((text) => text.trim().replace(/\s+/g, " "))
		.pipe(z.string().min(1, "Write something first").max(max));

/**
 * The web app picks the id of what it adds, so it can already be used while it's being saved. The
 * database picks one if it's left out.
 */
export const newId = z.uuid().optional();

/** A day up to today. Someone's today can be a day ahead of UTC's, so allow that much. */
export const pastDay = z
	.string()
	.refine(isDay, "Not a date")
	.refine((day) => day >= FIRST_DAY, "Too long ago")
	.refine((day) => day <= addDays(dayIn("UTC"), 1), "That day hasn't come yet");

/** Any date the app can deal with, including ones to come. */
export const anyDay = z
	.string()
	.refine((day) => isDay(day) && day >= FIRST_DAY && day < "2100-01-01", {
		error: "Not a date",
	});

/** Empty for none. */
export const note = z
	.string()
	.trim()
	.max(500)
	.nullish()
	.transform((text) => (text === "" ? null : text));

/** How long it took. 0 for not saying; left out, it stays as it was. */
export const minutes = z
	.number()
	.int()
	.min(0)
	.max(MAX_MINUTES)
	.nullish()
	.transform((n) => (n === 0 ? null : n));

/** "14:05" */
export const clock = z
	.string()
	.regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time");

export const color = z.enum(COLORS).or(z.string().regex(CUSTOM_COLOR));

export const username = z.string().trim().min(1, "Enter a username").max(40);

/** The id of someone else with this username. */
export async function findPerson(db: Db, username: string, myId: string) {
	const [found] = await db
		.select({ id: s.user.id })
		.from(s.user)
		.where(eq(s.user.username, username.replace(/^@/, "").toLowerCase()));
	if (!found)
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Nobody here has that username.",
		});
	if (found.id === myId)
		throw new TRPCError({ code: "BAD_REQUEST", message: "That’s you." });
	return found.id;
}

export const notFound = () => new TRPCError({ code: "NOT_FOUND" });

export async function assertOwnArea(
	db: Db,
	userId: string,
	areaId: string | null,
) {
	if (areaId === null) return;
	const [found] = await db
		.select({ id: s.area.id })
		.from(s.area)
		.where(and(eq(s.area.id, areaId), eq(s.area.userId, userId)));
	if (!found) throw notFound();
}

/** Turns a unique-name violation into a message for the form. */
export async function uniqueName<T>(what: string, write: Promise<T>) {
	try {
		return await write;
	} catch (error) {
		const cause = (error as { cause?: { code?: string } }).cause;
		if (cause?.code !== "23505") throw error;
		throw new TRPCError({
			code: "CONFLICT",
			message: `You already have ${what} with that name.`,
		});
	}
}
