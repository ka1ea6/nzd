import type { TRPCError } from "@trpc/server";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { auth } from "./auth.ts";
import { db } from "./db.ts";
import { env } from "./env.ts";
import { startLive } from "./live.ts";
import { pictures, sweepPictures } from "./pictures.ts";
import { watchZeroDays } from "./push.ts";
import { io } from "./trpc/announce.ts";
import { createContext } from "./trpc/init.ts";
import { appRouter } from "./trpc/router.ts";
import { sweepUnticked } from "./trpc/tracked.ts";

const app = express();
// Only trust X-Forwarded-For from known proxy hops, so req.ip (rate limits) can't be spoofed.
app.set("trust proxy", env.TRUST_PROXY);
app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));
app.use(cors({ origin: env.WEB_ORIGINS, credentials: true }));
// One limit per visitor for everything. Next passes the visitor's address on with its own calls.
app.use(
	rateLimit({
		windowMs: 60_000,
		limit: 300,
		standardHeaders: "draft-8",
		legacyHeaders: false,
	}),
);
// Cookie-authenticated writes may only come from our own sites. SameSite cookies and CORS already
// cover this; the check is a second layer. Server-to-server calls send no Origin and pass.
app.use((req, res, next) => {
	const { origin } = req.headers;
	const safe =
		req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
	if (!safe && origin && !env.WEB_ORIGINS.includes(origin)) {
		res.status(403).json({ error: "Forbidden origin" });
		return;
	}
	next();
});

// Better Auth reads the raw body itself, so it is mounted before express.json().
app.all("/api/auth/*splat", toNodeHandler(auth));
app.use("/api/pictures", pictures);
app.use(express.json({ limit: "100kb" }));

app.use(
	"/trpc",
	createExpressMiddleware({
		router: appRouter,
		createContext,
		onError: ({ error, path }: { error: TRPCError; path?: string }) => {
			if (error.code === "INTERNAL_SERVER_ERROR")
				console.error(`tRPC ${path ?? "?"}:`, error);
		},
	}),
);

app.use((_req, res) => {
	res.status(404).json({ error: "Not found" });
});
const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
	// body-parser errors (bad JSON, too large) carry a 4xx status and a safe message.
	const status: number = error.status ?? 500;
	if (status >= 500) console.error(error);
	res
		.status(status)
		.json({ error: status < 500 ? error.message : "Internal server error" });
};
app.use(errorHandler);

if (env.VAPID_PUBLIC_KEY) watchZeroDays(db);
setInterval(
	() =>
		Promise.all([sweepPictures(db), sweepUnticked(db)]).catch((error) =>
			console.error("Sweep:", error),
		),
	60 * 60_000,
).unref();

const server = app.listen(env.PORT, () =>
	console.log(`API listening on http://localhost:${env.PORT}`),
);
startLive(server, app);

function shutdown() {
	// Closes the server too. Pages connect again by themselves.
	io.close(() => process.exit(0));
	setTimeout(() => process.exit(1), 10_000).unref();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
