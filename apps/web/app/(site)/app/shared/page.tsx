import type { Metadata } from "next";
import { Live } from "@/components/live";
import { SharedList } from "@/components/share";
import { getMe } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Shared" };

/** The browser keeps it for 5 minutes, to go back to at once. Its queries bring it up to date. */
export const unstable_dynamicStaleTime = 300;

export default async function SharedPage() {
	await getMe();
	await getQueryClient().fetchQuery(trpc.shares.list.queryOptions());
	return (
		<>
			<Live />
			<h1 className="pt-4 md:pt-8">Shared</h1>
			<HydrateClient>
				<SharedList />
			</HydrateClient>
		</>
	);
}
