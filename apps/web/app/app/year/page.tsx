import type { Metadata } from "next";
import { YearRecord } from "@/components/record";
import { pickYear } from "@/lib/format";
import { getDates, getDays } from "@/lib/me";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Your year" };

export default async function YearPage({
	searchParams,
}: {
	searchParams: Promise<{ year?: string }>;
}) {
	const [days, dates] = await Promise.all([getDays(), getDates()]);
	const year = pickYear((await searchParams).year, days.today, dates);
	await getQueryClient().fetchQuery(trpc.tracked.queryOptions());
	return (
		<HydrateClient>
			<YearRecord {...days} year={year} />
		</HydrateClient>
	);
}
