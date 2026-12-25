import { type NextRequest, NextResponse } from "next/server";
import { hasSessionCookie } from "@/lib/session-cookie";

const POSTHOG =
	process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

export function proxy(request: NextRequest) {
	const { pathname, search } = request.nextUrl;
	if (pathname.startsWith("/ingest/")) {
		const path = pathname.slice("/ingest".length);
		const host = path.startsWith("/static/")
			? POSTHOG.replace(".i.", "-assets.i.")
			: POSTHOG;
		// Our cookies come along with these requests, and the login is one of them.
		const headers = new Headers(request.headers);
		headers.delete("cookie");
		return NextResponse.rewrite(new URL(path + search, host), {
			request: { headers },
		});
	}
	// Only checks that a session cookie exists, for a fast redirect. The API checks the session itself.
	if (hasSessionCookie(request)) return NextResponse.next();
	return NextResponse.redirect(new URL("/sign-in", request.url));
}

export const config = { matcher: ["/app/:path*", "/ingest/:path*"] };
