import { randomUUID } from "node:crypto";
import { type Db, schema as s } from "@nzd/db";
import { isStepDone, MAX_STEPS, planDay, REPEATS } from "@nzd/db/rules";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { protectedProcedure, router } from "../init.ts";
import {
	anyDay,
	assertOwnArea,
	clock,
	line,
	newId,
	notFound,
	pastDay,
} from "../shared.ts";

const step = z.object({
	id: newId,
	text: line(200),
	/** Only if the plan doesn't repeat. */
	day: anyDay.nullable(),
	/** Only with a day. */
	time: clock.nullish(),
	/** The one-off it became, and the day it was done, to keep or bring back what was ticked. */
	winId: z.uuid().nullable(),
	doneOn: pastDay.nullish(),
});
const fields = z.object({
	areaId: z.uuid().nullable(),
	day: anyDay,
	text: line(200),
	repeat: z.enum(REPEATS).nullable(),
	doneUntil: anyDay.nullable(),
	/** Whether each step is a step forward too, or only the whole plan. */
	countSteps: z.boolean().optional(),
	/** The whole list, in order. Left out, they stay as they are. */
	steps: z.array(step).max(MAX_STEPS).optional(),
});
const id = z.uuid();
const own = (userId: string, id: string) =>
	and(eq(s.plan.id, id), eq(s.plan.userId, userId));

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Replaces a plan's steps. Those already done get a one-off if steps count now, or lose it if they
 * don't.
 */
async function writeSteps(
	tx: Tx,
	plan: typeof s.plan.$inferSelect,
	steps: z.infer<typeof step>[],
) {
	const { userId, areaId, countSteps } = plan;
	await tx.delete(s.planStep).where(eq(s.planStep.planId, plan.id));
	if (!steps.length) return;
	const wins = await tx
		.select({ id: s.win.id, day: s.win.day })
		.from(s.win)
		.where(
			and(
				eq(s.win.userId, userId),
				inArray(
					s.win.id,
					steps.flatMap((one) => one.winId ?? []),
				),
			),
		);
	const missing: (typeof s.win.$inferInsert)[] = [];
	const rows = steps.map(({ id, text, day, time, winId, doneOn }, position) => {
		const win = wins.find((w) => w.id === winId);
		// One that's gone, or isn't theirs, opens the step again unless it says when it was done.
		const done = win?.day ?? doneOn ?? null;
		const counted = countSteps && done ? (winId ?? randomUUID()) : null;
		if (counted && done && !win)
			missing.push({ id: counted, userId, areaId, text, day: done });
		return {
			id,
			planId: plan.id,
			position,
			text,
			day: plan.repeat ? null : day,
			time: plan.repeat || !day ? null : time,
			winId: counted,
			doneOn: counted ? null : done,
		};
	});
	if (!countSteps && wins.length)
		await tx.delete(s.win).where(
			inArray(
				s.win.id,
				wins.map((w) => w.id),
			),
		);
	const logged = missing.length
		? await tx.insert(s.win).values(missing).onConflictDoNothing().returning()
		: [];
	const added = await tx
		.insert(s.planStep)
		.values(rows)
		.onConflictDoNothing()
		.returning({ id: s.planStep.id });
	// An id that's taken is from another plan, or someone else's.
	if (added.length !== steps.length || logged.length !== missing.length)
		throw notFound();
}

export const plansRouter = router({
	add: protectedProcedure
		.input(fields.extend({ id: newId }))
		.mutation(async ({ ctx, input: { steps = [], ...plan } }) => {
			const userId = ctx.session.user.id;
			await assertOwnArea(ctx.db, userId, plan.areaId);
			await ctx.db.transaction(async (tx) => {
				const [added] = await tx
					.insert(s.plan)
					.values({ ...plan, userId })
					.onConflictDoNothing()
					.returning();
				if (added) await writeSteps(tx, added, steps);
			});
		}),

	update: protectedProcedure
		.input(fields.extend({ id }))
		.mutation(async ({ ctx, input: { id, steps, ...plan } }) => {
			const userId = ctx.session.user.id;
			await assertOwnArea(ctx.db, userId, plan.areaId);
			await ctx.db.transaction(async (tx) => {
				const [found] = await tx
					.update(s.plan)
					.set(plan)
					.where(own(userId, id))
					.returning();
				if (!found) throw notFound();
				if (steps) await writeSteps(tx, found, steps);
			});
		}),

	/**
	 * Writes down a one-off on the day it was done, and returns its id. Removing that opens the plan
	 * again. One that repeats goes on as a new plan, `next`, and what was done stays as it is.
	 */
	done: protectedProcedure
		.input(
			z.object({
				id,
				day: pastDay,
				winId: newId,
				next: z
					.object({ id, stepIds: z.array(z.uuid()).max(MAX_STEPS) })
					.optional(),
			}),
		)
		.mutation(({ ctx, input }) =>
			ctx.db.transaction(async (tx) => {
				const userId = ctx.session.user.id;
				// Locked, so two quick taps can't log a one-off twice.
				const [plan] = await tx
					.select()
					.from(s.plan)
					.where(own(userId, input.id))
					.for("update");
				if (!plan || plan.winId) throw notFound();
				const [win] = await tx
					.insert(s.win)
					.values({
						id: input.winId,
						userId,
						areaId: plan.areaId,
						text: plan.text,
						day: input.day,
					})
					.returning({ id: s.win.id });
				if (!win) throw new Error("No one-off came back");
				// Doing it early counts for the one that's coming, and late for the one missed.
				const due = planDay(plan, input.day);
				if (plan.repeat) {
					const [next] = await tx
						.insert(s.plan)
						.values({ ...plan, id: input.next?.id, doneUntil: due })
						.returning({ id: s.plan.id });
					if (!next) throw new Error("No plan came back");
					const steps = await tx
						.select({
							id: s.planStep.id,
							text: s.planStep.text,
							position: s.planStep.position,
							doneOn: s.planStep.doneOn,
							countedOn: s.win.day,
						})
						.from(s.planStep)
						.leftJoin(s.win, eq(s.win.id, s.planStep.winId))
						.where(eq(s.planStep.planId, plan.id))
						.orderBy(asc(s.planStep.position));
					if (steps.length)
						await tx.insert(s.planStep).values(
							steps.map(({ text, position }, i) => ({
								id: input.next?.stepIds[i],
								planId: next.id,
								position,
								text,
							})),
						);
					// What was ticked an earlier time round wasn't done this time.
					const old = steps.filter(
						({ doneOn, countedOn }) =>
							!isStepDone(plan, { doneOn: countedOn ?? doneOn }, input.day),
					);
					await tx
						.update(s.planStep)
						.set({ winId: null, doneOn: null })
						.where(
							inArray(
								s.planStep.id,
								old.map((step) => step.id),
							),
						);
				}
				await tx
					.update(s.plan)
					.set({ winId: win.id, day: due, repeat: null, doneUntil: null })
					.where(eq(s.plan.id, plan.id));
				return win.id;
			}),
		),

	/**
	 * Marks one step as done, or opens it again if there's no day. If the plan's steps count, that's
	 * a one-off, and removing it opens the step too.
	 */
	tick: protectedProcedure
		.input(z.object({ id, stepId: id, day: pastDay.nullable(), winId: newId }))
		.mutation(({ ctx, input }) =>
			ctx.db.transaction(async (tx) => {
				const userId = ctx.session.user.id;
				// Locked, so two quick taps can't log it twice.
				const [plan] = await tx
					.select()
					.from(s.plan)
					.where(own(userId, input.id))
					.for("update");
				const [step] = await tx
					.select({
						text: s.planStep.text,
						winId: s.planStep.winId,
						doneOn: s.planStep.doneOn,
						countedOn: s.win.day,
					})
					.from(s.planStep)
					.leftJoin(s.win, eq(s.win.id, s.planStep.winId))
					.where(
						and(
							eq(s.planStep.id, input.stepId),
							eq(s.planStep.planId, input.id),
						),
					);
				if (!plan || !step) throw notFound();
				const { day } = input;
				const doneOn = step.countedOn ?? step.doneOn;
				if (day && isStepDone(plan, { doneOn }, day)) throw notFound();
				if (!day && step.winId)
					await tx.delete(s.win).where(eq(s.win.id, step.winId));
				const [win] =
					day && plan.countSteps
						? await tx
								.insert(s.win)
								.values({
									id: input.winId,
									userId,
									areaId: plan.areaId,
									text: step.text,
									day,
								})
								.returning({ id: s.win.id })
						: [];
				await tx
					.update(s.planStep)
					.set({ winId: win?.id ?? null, doneOn: win ? null : day })
					.where(eq(s.planStep.id, input.stepId));
				return win?.id ?? null;
			}),
		),

	remove: protectedProcedure
		.input(z.object({ id }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db.delete(s.plan).where(own(ctx.session.user.id, input.id));
		}),
});
