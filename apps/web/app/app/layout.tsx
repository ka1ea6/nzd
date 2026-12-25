import { SiteHeader } from "@/components/header";
import { Identify } from "@/components/identify";
import { Install } from "@/components/install";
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
			<footer className="mx-auto mt-14 max-w-5xl">
				<Install variant="link" className="border-x-0" />
			</footer>
		</CalendarProvider>
	);
}
