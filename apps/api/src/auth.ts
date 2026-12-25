import { schema } from "@nzd/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
	APIError,
	createAuthMiddleware,
	getSessionFromCtx,
} from "better-auth/api";
import { username } from "better-auth/plugins";
import { db } from "./db.ts";
import { env } from "./env.ts";
import { canMail, sendMail } from "./mail.ts";

const DAY = 60 * 60 * 24;

/** Better Auth requires an email, so an account without one has a placeholder nobody reads. */
const PLACEHOLDER = "@users.nzd.invalid";
/**
 * The email someone added, or null. It's only ever saved once they've opened the link sent to it, so
 * having one is proof enough: Better Auth's own `emailVerified` isn't used.
 */
export const realEmail = (email: string) =>
	email.endsWith(PLACEHOLDER) ? null : email;

export const auth = betterAuth({
	baseURL: env.BETTER_AUTH_URL,
	basePath: "/api/auth",
	secret: env.BETTER_AUTH_SECRET,
	trustedOrigins: env.WEB_ORIGINS,
	database: drizzleAdapter(db, { provider: "pg", schema }),
	emailAndPassword: {
		enabled: true,
		minPasswordLength: 8,
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: canMail
			? async ({ user, token }) => {
					const to = realEmail(user.email);
					if (!to) return;
					// Not awaited: a slower answer would give away that the email has an account.
					sendMail({
						to,
						subject: "Reset your No Zero Days password",
						text: `Someone asked to reset the password for ${user.name}. If it was you, pick a new one here:

${env.WEB_ORIGINS[0]}/reset-password?token=${token}

The link works once, for an hour. If it wasn’t you, ignore this and nothing changes.`,
					}).catch((error) => console.error("mail:", error));
				}
			: undefined,
	},
	user: { changeEmail: { enabled: true } },
	emailVerification: {
		sendVerificationEmail: canMail
			? ({ user, token }) =>
					sendMail({
						to: user.email,
						subject: "Confirm your email for No Zero Days",
						text: `Open this to use this email for ${user.name}’s account:

${env.BETTER_AUTH_URL}/api/auth/verify-email?token=${token}&callbackURL=${encodeURIComponent(`${env.WEB_ORIGINS[0]}/email-confirmed`)}

The link works for an hour. If you didn’t ask for this, ignore it.`,
					})
			: undefined,
	},
	session: { expiresIn: 90 * DAY },
	plugins: [username({ displayUsername: false })],
	// No screen uses either. A new username would no longer match the placeholder email below, and
	// the other would write to that placeholder.
	disabledPaths: ["/update-user", "/send-verification-email"],
	hooks: {
		before: createAuthMiddleware(async (ctx) => {
			// Whoever has the email can reset the password, so an open session isn't enough to change it.
			if (ctx.path === "/change-email") {
				const session = await getSessionFromCtx(ctx);
				if (!session) throw new APIError("UNAUTHORIZED");
				const { newEmail, password } = ctx.body ?? {};
				const { internalAdapter, password: hasher } = ctx.context;
				const account = await internalAdapter.findCredentialAccount(
					session.user.id,
				);
				if (
					typeof password !== "string" ||
					password.length > 128 ||
					!account?.password ||
					!(await hasher.verify({ hash: account.password, password }))
				)
					throw new APIError("BAD_REQUEST", {
						message: "That’s not your password.",
					});
				if (String(newEmail).toLowerCase().endsWith(PLACEHOLDER))
					throw new APIError("BAD_REQUEST", {
						message: "Use an email you can open.",
					});
				return;
			}
			// People sign up with a username only. The placeholder is made here so a client can't choose
			// its own.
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
						email: `${name.toLowerCase()}${PLACEHOLDER}`,
					},
				},
			};
		}),
	},
	// On in development too, so limits behave the same everywhere. The tests sign in too fast for it.
	rateLimit: {
		enabled: env.NODE_ENV !== "test",
		// These send mail, so they get far fewer tries.
		customRules: {
			"/request-password-reset": { window: 600, max: 5 },
			"/change-email": { window: 600, max: 5 },
		},
	},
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
