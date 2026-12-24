import "server-only";

import type { AppRouter } from "@nzd/api/trpc";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { createTRPCClient, httpLink, TRPCClientError } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import superjson from "superjson";
import { API_URL } from "../env";
import { makeQueryClient } from "./query-client";

/** One query client per server request. */
export const getQueryClient = cache(makeQueryClient);

/** For server components: calls the API with the visitor's cookies. */
export const trpc = createTRPCOptionsProxy<AppRouter>({
	client: createTRPCClient<AppRouter>({
		links: [
			httpLink({
				// In Docker the web server reaches the API directly (API_INTERNAL_URL, e.g. http://api:4100)
				// rather than through the public domain.
				url: `${process.env.API_INTERNAL_URL ?? API_URL}/trpc`,
				transformer: superjson,
				headers: async () => {
					const from = await headers();
					return {
						cookie: from.get("cookie") ?? "",
						// So the API limits each visitor, not this server on behalf of all of them.
						"x-forwarded-for": from.get("x-forwarded-for") ?? "",
					};
				},
			}),
		],
	}),
	queryClient: getQueryClient,
});

/** For `catch` on a page's main query: what isn't there, or isn't theirs to see, is a 404. */
export function orNotFound(error: unknown): never {
	if (
		error instanceof TRPCClientError &&
		["NOT_FOUND", "BAD_REQUEST"].includes(error.data?.code)
	)
		notFound();
	throw error;
}

/** Hands everything prefetched on the server to the client's query cache. */
export function HydrateClient({ children }: { children: React.ReactNode }) {
	return (
		<HydrationBoundary state={dehydrate(getQueryClient())}>
			{children}
		</HydrationBoundary>
	);
}
