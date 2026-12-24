import Link from "next/link";
import { findMe, getDays } from "@/lib/me";
import { getQueryClient, trpc } from "@/lib/trpc/server";

export function Header({ children }: { children?: React.ReactNode }) {
	return (
		<header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 py-5">
			<Link href="/" className="font-bold text-lg tracking-tight no-underline">
				No Zero Days
			</Link>
			<nav className="flex items-center gap-3 max-sm:text-sm sm:gap-5">
				{children}
			</nav>
		</header>
	);
}

/** The app's own links, or a way in on the pages anyone can open. */
export async function SiteHeader() {
	if (!(await findMe()))
		return (
			<Header>
				<Link href="/sign-in">Log in</Link>
				<Link href="/sign-up">Sign up</Link>
			</Header>
		);
	const { today } = await getDays();
	const challenges = await getQueryClient().fetchQuery(
		trpc.challenges.list.queryOptions({ today }),
	);
	const invites = challenges.filter(
		(c) => c.invited && !c.joined && c.endsOn >= today,
	).length;
	return (
		<Header>
			<Link href="/app/challenges">
				Challenges
				{invites > 0 && (
					<span className="ml-1.5 inline-block min-w-5 rounded-full bg-foreground px-1.5 text-center font-semibold text-sm text-white">
						{invites}
						<span className="sr-only"> new</span>
					</span>
				)}
			</Link>
			<Link href="/app/shared">Shared</Link>
			<Link href="/app/settings">Settings</Link>
		</Header>
	);
}
