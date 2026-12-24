import { getSessionCookie } from "better-auth/cookies";

/** Whether there's a cookie from our API. It may have expired: only the API can tell. */
export const hasSessionCookie = (request: Request | Headers) =>
	// The same prefix as cookiePrefix in apps/api/src/auth.ts.
	getSessionCookie(request, { cookiePrefix: "nzd" }) !== null;
