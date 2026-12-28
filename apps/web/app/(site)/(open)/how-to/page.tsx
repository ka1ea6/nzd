import type { Metadata } from "next";
import { HowTo } from "@/components/how-to";
import { PARTS } from "@/lib/how-to";

type Props = { searchParams: Promise<{ part?: string | string[] }> };

const pick = async ({ searchParams }: Props) => {
	const { part } = await searchParams;
	return PARTS.find((p) => p.id === part);
};

/** What a chat shows when the link is sent, along with opengraph-image.jpg. */
export async function generateMetadata(props: Props): Promise<Metadata> {
	const part = await pick(props);
	const title = part ? part.name : "How to use it";
	const description = part
		? "See how it’s done in No Zero Days, tap by tap."
		: "See it all in 2 minutes, or go through it tap by tap.";
	return {
		title,
		description,
		openGraph: {
			title: part ? `${title} in No Zero Days` : "How to use No Zero Days",
			description,
			siteName: "No Zero Days",
			type: "website",
		},
	};
}

export default async function HowToPage(props: Props) {
	return (
		<>
			<h1>How to use No Zero Days</h1>
			<p className="mt-3 text-lg text-muted-foreground leading-snug">
				See it all in 2 minutes, or pick the part you need.
			</p>
			<HowTo part={await pick(props)} />
		</>
	);
}
