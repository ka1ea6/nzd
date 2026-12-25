import { env } from "./env.ts";

type Mail = { to: string; subject: string; text: string };

/** In development mail is printed instead, so only a live site needs a key. */
export const canMail = env.NODE_ENV !== "production" || !!env.RESEND_API_KEY;

/** Plain text, through Resend. Never sends anything from the tests. */
export async function sendMail(mail: Mail) {
	if (!env.RESEND_API_KEY || env.NODE_ENV === "test") {
		console.log(`Mail to ${mail.to}: ${mail.subject}\n${mail.text}`);
		return;
	}
	const res = await fetch("https://api.resend.com/emails", {
		method: "POST",
		headers: {
			authorization: `Bearer ${env.RESEND_API_KEY}`,
			"content-type": "application/json",
		},
		body: JSON.stringify({ from: env.MAIL_FROM, ...mail }),
		signal: AbortSignal.timeout(10_000),
	});
	if (!res.ok) throw new Error(`Resend: ${res.status} ${await res.text()}`);
}
