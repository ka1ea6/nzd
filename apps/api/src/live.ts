import type { Server } from "node:http";
import { TRPCError } from "@trpc/server";
import type { Express } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { db } from "./db.ts";
import { env } from "./env.ts";
import { io, OPEN, type Topic } from "./trpc/announce.ts";
import { createContext } from "./trpc/init.ts";
import { visible } from "./trpc/routers/challenges.ts";
import { findShared } from "./trpc/routers/shares.ts";
import { notFound } from "./trpc/shared.ts";

/** What a page asks to hear about: one challenge, one share, or else what's theirs, plus what's open. */
const asked = z
	.object({ challenge: z.uuid(), share: z.uuid(), open: z.boolean() })
	.partial();

async function topicsFor(
	auth: unknown,
	me: string | undefined,
): Promise<Topic[]> {
	const { data } = asked.safeParse(auth);
	if (data?.challenge)
		return [(await visible(db, data.challenge, me)).challenge.id];
	if (data?.share) return [(await findShared(db, data.share, me)).share.id];
	if (!data || !me) throw notFound();
	return data.open ? [me, OPEN] : [me];
}

/** Each connection asks once, so the rate limit below covers the queries too. */
const heard = new WeakSet<object>();
io.use(async (socket, next) => {
	if (heard.has(socket.conn)) return next(new Error("Not found"));
	heard.add(socket.conn);
	try {
		const { session } = await createContext({ req: socket.request });
		const { auth } = socket.handshake;
		await socket.join(await topicsFor(auth, session?.user.id));
		next();
	} catch (error) {
		// A page that's refused doesn't try again. One that's cut off does.
		if (error instanceof TRPCError && error.code === "NOT_FOUND")
			return next(new Error("Not found"));
		console.error("Live:", error);
		socket.conn.close();
	}
});

/** These requests don't go through the app, so its checks are repeated here. */
export function startLive(server: Server, app: Express) {
	io.attach(server, {
		path: "/trpc/live", // the proxy already sends /trpc here
		cors: { origin: env.WEB_ORIGINS, credentials: true },
		// CORS doesn't cover WebSockets, and the login cookie comes along whoever opens one. Browsers
		// always say where those come from, but not a plain request to the same site.
		allowRequest: ({ headers: { origin } }, answer) =>
			answer(null, !origin || env.WEB_ORIGINS.includes(origin)),
		maxHttpBufferSize: 10_000,
	});
	const limit = rateLimit({
		windowMs: 60_000,
		limit: 300,
		standardHeaders: false,
		legacyHeaders: false,
		handler: (_req, res) => {
			res.statusCode = 429;
			res.end();
		},
	});
	io.engine.use((req: never, res: never, next: never) =>
		// Express's own `req.ip`, which knows which proxies to trust.
		limit(Object.setPrototypeOf(req, app.request), res, next),
	);
}
