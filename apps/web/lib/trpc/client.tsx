"use client";

import type { AppRouter } from "@nzd/api/trpc";
import {
	MutationCache,
	type QueryClient,
	QueryClientProvider,
} from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import { useState } from "react";
import superjson from "superjson";
import { track } from "../analytics";
import { API_URL } from "../env";
import { makeQueryClient } from "./query-client";

export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();

let browserQueryClient: QueryClient | undefined;
function getQueryClient() {
	// A fresh client per server render; one shared client in the browser.
	if (typeof window === "undefined") return makeQueryClient();
	browserQueryClient ??= makeQueryClient(
		new MutationCache({
			// Every change that's saved, by the name of its API call: "habits.mark", "plans.add".
			onSuccess: (_data, _input, _result, { options }) => {
				const [path] = (options.mutationKey ?? []) as [string[]?];
				if (path) track(path.join("."));
			},
		}),
	);
	return browserQueryClient;
}

function makeTrpcClient() {
	return createTRPCClient<AppRouter>({
		links: [
			httpBatchLink({
				url: `${API_URL}/trpc`,
				transformer: superjson,
				fetch: (url, init) => fetch(url, { ...init, credentials: "include" }),
			}),
		],
	});
}

export function TRPCReactProvider({ children }: { children: React.ReactNode }) {
	const queryClient = getQueryClient();
	const [trpcClient] = useState(makeTrpcClient);
	return (
		<QueryClientProvider client={queryClient}>
			<TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
				{children}
			</TRPCProvider>
		</QueryClientProvider>
	);
}
