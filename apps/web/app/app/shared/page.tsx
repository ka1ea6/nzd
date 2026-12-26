import type { Metadata } from "next";
import Link from "next/link";
import { Live } from "@/components/live";
import { ManageShare } from "@/components/share";
import { areaHex } from "@/lib/colors";
import { getMe } from "@/lib/me";
import { getQueryClient, trpc } from "@/lib/trpc/server";

export const metadata: Metadata = { title: "Shared" };

const hex = (color: string | null) => areaHex(color ? { color } : undefined);

export default async function SharedPage() {
	await getMe();
	const { mine, withMe } = await getQueryClient().fetchQuery(
		trpc.shares.list.queryOptions(),
	);
	return (
		<>
			<Live />
			<h1 className="pt-4 md:pt-8">Shared</h1>
			<section className="mt-9">
				<h2 className="mb-4">With you</h2>
				{withMe.length ? (
					<ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
						{withMe.map((share) => (
							<li key={share.id}>
								<Link
									href={`/s/${share.id}`}
									className="tile block h-full no-underline"
									style={{ background: hex(share.color) }}
								>
									<span className="wrap-anywhere block font-bold text-xl leading-tight">
										{share.name}
									</span>
									<span className="mt-1.5 block">{share.owner}</span>
								</Link>
							</li>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground">
						Nothing yet. When someone shares an area or a habit with your
						username, it shows up here.
					</p>
				)}
			</section>
			<section className="mt-12">
				<h2 className="mb-4">By you</h2>
				{mine.length ? (
					<ul className="grid gap-3 md:grid-cols-2">
						{mine.map(({ id, name, color, areaId, habitId, ...share }) => (
							<li
								key={id}
								className="tile flex items-center justify-between gap-4"
								style={{ background: hex(color) }}
							>
								<div className="min-w-0">
									<Link
										href={`/s/${id}`}
										className="wrap-anywhere font-bold text-xl leading-tight"
									>
										{name}
									</Link>
									<p className="wrap-anywhere mt-1.5">
										{[share.isPublic && "Anyone with the link", ...share.people]
											.filter(Boolean)
											.join(", ")}
									</p>
								</div>
								<ManageShare
									what={areaId ? { areaId } : { habitId: habitId ?? "" }}
									name={name}
								/>
							</li>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground">
						You’re not sharing anything. Use the share button on an area, or on
						a habit’s own page.
					</p>
				)}
			</section>
		</>
	);
}
