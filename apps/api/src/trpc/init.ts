import type { IncomingMessage } from "node:http";
import { initTRPC, TRPCError } from "@trpc/server";
import { fromNodeHeaders } from "better-auth/node";
import superjson from "superjson";
import { auth } from "../auth.ts";
import { db } from "../db.ts";
import { env } from "../env.ts";
import { announcer } from "./announce.ts";

export async function createContext({ req }: { req: IncomingMessage }) {
	const session = await auth.api.getSession({
		headers: fromNodeHeaders(req.headers),
	});
	return { db, session };
}

export type Context = Awaited<ReturnType<typeof createContext>>;

const t = initTRPC.context<Context>().create({
	transformer: superjson,
	errorFormatter({ shape, error }) {
		// Don't leak database or library messages to clients in production.
		if (env.NODE_ENV === "production" && error.code === "INTERNAL_SERVER_ERROR")
			return { ...shape, message: "Internal server error" };
		return shape;
	},
});

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure
	.use(({ ctx, next }) => {
		if (!ctx.session) throw new TRPCError({ code: "UNAUTHORIZED" });
		return next({ ctx: { ...ctx, session: ctx.session } });
	})
	// Every change goes through here, so pages that show it to others hear about it.
	.use(async ({ ctx, type, path, getRawInput, next }) => {
		if (type !== "mutation") return next();
		const announce = await announcer(ctx.db, path, await getRawInput());
		const result = await next();
		if (result.ok) void announce();
		return result;
	});
