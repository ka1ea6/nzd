import { schema } from "@nzd/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { username } from "better-auth/plugins";
import { db } from "./db.ts";
import { env } from "./env.ts";

const DAY = 60 * 60 * 24;

export const auth = betterAuth({
	baseURL: env.BETTER_AUTH_URL,
	basePath: "/api/auth",
	secret: env.BETTER_AUTH_SECRET,
	trustedOrigins: env.WEB_ORIGINS,
	database: drizzleAdapter(db, { provider: "pg", schema }),
	emailAndPassword: { enabled: true, minPasswordLength: 8 },
	session: { expiresIn: 90 * DAY },
	plugins: [username({ displayUsername: false })],
	// No screen uses it, and a new username would no longer match the placeholder email below.
	disabledPaths: ["/update-user"],
	hooks: {
		// People sign up with a username only. Better Auth requires an email, so every account gets a
		// placeholder nobody reads, made here so a client can't choose its own.
		before: createAuthMiddleware(async (ctx) => {
			if (ctx.path !== "/sign-up/email") return;
			const name = ctx.body?.username;
			if (typeof name !== "string" || !name)
				throw new APIError("BAD_REQUEST", { message: "Enter a username" });
			return {
				context: {
					...ctx,
					body: {
						username: name,
						name,
						password: ctx.body.password,
						email: `${name.toLowerCase()}@users.nzd.invalid`,
					},
				},
			};
		}),
	},
	// On in development too, so limits behave the same everywhere. The tests sign in too fast for it.
	rateLimit: { enabled: env.NODE_ENV !== "test" },
	advanced: {
		// Our own name: cookies on localhost are shared by every port, so another Better Auth app would
		// otherwise overwrite this one's login. apps/web/lib/session-cookie.ts reads it.
		cookiePrefix: "nzd",
		useSecureCookies: env.NODE_ENV === "production",
		crossSubDomainCookies: env.COOKIE_DOMAIN
			? { enabled: true, domain: env.COOKIE_DOMAIN }
			: undefined,
	},
});
