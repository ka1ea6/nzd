import { z } from "zod";

const optional = z
	.string()
	.optional()
	.transform((value) => value || undefined);

const parsed = z
	.object({
		NODE_ENV: z
			.enum(["development", "test", "production"])
			.default("development"),
		PORT: z.coerce.number().int().positive().default(4200),
		DATABASE_URL: z.url(),
		BETTER_AUTH_SECRET: z.string().min(32),
		BETTER_AUTH_URL: z.url(),
		WEB_ORIGINS: z
			.string()
			.default("")
			.transform((value) =>
				value
					.split(",")
					.map((item) => item.trim())
					.filter(Boolean),
			)
			.refine((origins) => origins.length > 0, "Set at least one origin"),
		COOKIE_DOMAIN: optional,
		TRUST_PROXY: z.coerce.number().int().min(0).default(0),
		// Signs the evening reminder. Without the pair, the app says reminders aren't set up.
		VAPID_PUBLIC_KEY: optional,
		VAPID_PRIVATE_KEY: optional,
		// A private Cloudflare R2 bucket for pictures. Without all four they go to apps/api/uploads.
		R2_ACCOUNT_ID: optional,
		R2_ACCESS_KEY_ID: optional,
		R2_SECRET_ACCESS_KEY: optional,
		R2_BUCKET: optional,
		// Sends the links for adding an email and resetting a password. Without the pair, a live site offers neither.
		RESEND_API_KEY: optional,
		MAIL_FROM: optional,
	})
	.refine(
		(e) => !e.VAPID_PUBLIC_KEY === !e.VAPID_PRIVATE_KEY,
		"Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY together, or neither",
	)
	.refine(
		(e) => !e.RESEND_API_KEY === !e.MAIL_FROM,
		"Set RESEND_API_KEY and MAIL_FROM together, or neither",
	)
	.refine(
		(e) =>
			new Set(
				[
					e.R2_ACCOUNT_ID,
					e.R2_ACCESS_KEY_ID,
					e.R2_SECRET_ACCESS_KEY,
					e.R2_BUCKET,
				].map(Boolean),
			).size === 1,
		"Set all four R2_ variables, or none",
	)
	.safeParse(process.env);

if (!parsed.success) {
	console.error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
	process.exit(1);
}

export const env = parsed.data;
