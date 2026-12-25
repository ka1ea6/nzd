import "server-only";

import { type Day, dayIn } from "@nzd/db/rules";
import { TRPCClientError } from "@trpc/client";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { CALENDARS, type Calendar, type Dates, isCalendar } from "./format";
import { getQueryClient, trpc } from "./trpc/server";

/** The signed-in user, once per request, or null. */
export const findMe = cache(async () => {
	// Read headers here, not only inside the tRPC link: the client wraps Next's "this page is
	// dynamic" signal in a TRPCClientError, and the build would try to prerender the page.
	await headers();
	return getQueryClient()
		.fetchQuery(trpc.me.queryOptions())
		.catch((error: unknown) => {
			if (
				error instanceof TRPCClientError &&
				error.data?.code === "UNAUTHORIZED"
			)
				return null;
			throw error;
		});
});

/** The signed-in user. Sends everyone else to log in, including when the session has expired. */
export async function getMe() {
	return (await findMe()) ?? redirect("/sign-in");
}

/** The person's timezone. use-local-day.ts keeps the cookie. */
export async function getTimeZone() {
	const tz = (await cookies()).get("tz")?.value ?? "UTC";
	try {
		dayIn(tz);
		return tz;
	} catch {
		return "UTC"; // a mangled cookie
	}
}

/** The calendar picked in settings. */
export async function getCalendar(): Promise<Calendar> {
	const picked = (await cookies()).get("calendar")?.value;
	return isCalendar(picked) ? picked : "gregorian";
}

/** For pages. Components in the browser have `useDates`. */
export const getDates = async (): Promise<Dates> =>
	CALENDARS[await getCalendar()];

/** Today, and the day they joined, where the person is. */
export async function getDays(): Promise<{ today: Day; joined: Day }> {
	const [me, tz] = await Promise.all([getMe(), getTimeZone()]);
	return { today: dayIn(tz), joined: dayIn(tz, me.createdAt) };
}
