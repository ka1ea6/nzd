import { type NextRequest, NextResponse } from "next/server";
import { hasSessionCookie } from "@/lib/session-cookie";

// Only checks that a session cookie exists, for a fast redirect. The API checks the session itself.
export function proxy(request: NextRequest) {
	if (hasSessionCookie(request)) return NextResponse.next();
	return NextResponse.redirect(new URL("/sign-in", request.url));
}

export const config = { matcher: ["/app/:path*"] };
