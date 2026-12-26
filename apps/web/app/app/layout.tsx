import Link from "next/link";
import { SiteHeader } from "@/components/header";
import { Identify } from "@/components/identify";
import { Install } from "@/components/install";
import { buttonVariants } from "@/components/ui/button";
import { CalendarProvider } from "@/lib/dates";
import { getCalendar, getMe } from "@/lib/me";

export default async function SignedInLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const { id, name } = await getMe();
	return (
		<CalendarProvider calendar={await getCalendar()}>
			<Identify id={id} username={name} />
			<SiteHeader />
			<main className="mx-auto max-w-5xl">{children}</main>
			<footer className="mx-auto mt-14 flex max-w-5xl flex-wrap gap-x-6 gap-y-3">
				<Install variant="link" className="border-x-0" />
				<Link
					href="/how-to"
					className={buttonVariants({
						variant: "link",
						size: null,
						className: "border-x-0",
					})}
				>
					How to use it
				</Link>
			</footer>
		</CalendarProvider>
	);
}
