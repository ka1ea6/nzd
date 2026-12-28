import Link from "next/link";
import { Menu, Tabs } from "@/components/menu";
import { buttonVariants } from "@/components/ui/button";
import { findMe, getDays } from "@/lib/me";
import { getQueryClient, trpc } from "@/lib/trpc/server";
import { cn } from "@/lib/utils";

function Header({
	children,
	className,
}: {
	children: React.ReactNode;
	/** For the links, not the name. */
	className?: string;
}) {
	return (
		<header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 py-5">
			<Link href="/" className="font-bold text-lg tracking-tight no-underline">
				No Zero Days
			</Link>
			<nav className={cn("flex items-center gap-2", className)}>{children}</nav>
		</header>
	);
}

/** For people who aren't logged in. */
export const GuestHeader = () => (
	<Header>
		<Link
			href="/sign-in"
			className={buttonVariants({ variant: "link", className: "px-3" })}
		>
			Log in
		</Link>
		<Link href="/sign-up" className={buttonVariants()}>
			Sign up
		</Link>
	</Header>
);

/** The app's own pages, or a way in on the pages anyone can open. */
export async function SiteHeader() {
	if (!(await findMe())) return <GuestHeader />;
	const { today } = await getDays();
	const challenges = await getQueryClient().fetchQuery(
		trpc.challenges.list.queryOptions({ today }),
	);
	const invites = challenges.filter(
		(c) => c.invited && !c.joined && c.endsOn >= today,
	).length;
	return (
		<>
			<Header className="max-sm:hidden">
				<Menu invites={invites} />
			</Header>
			<Tabs invites={invites} />
		</>
	);
}
