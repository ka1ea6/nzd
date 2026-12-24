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
	})
	.refine(
		(e) => !e.VAPID_PUBLIC_KEY === !e.VAPID_PRIVATE_KEY,
		"Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY together, or neither",
	)
	.safeParse(process.env);

if (!parsed.success) {
	console.error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
	process.exit(1);
}

export const env = parsed.data;
