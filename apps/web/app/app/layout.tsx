import { SiteHeader } from "@/components/header";
import { Install } from "@/components/install";
import { CalendarProvider } from "@/lib/dates";
import { getCalendar, getMe } from "@/lib/me";

export default async function SignedInLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	await getMe();
	return (
		<CalendarProvider calendar={await getCalendar()}>
			<SiteHeader />
			<main className="mx-auto max-w-5xl">{children}</main>
			<footer className="mx-auto mt-14 max-w-5xl">
				<Install variant="link" className="border-x-0" />
			</footer>
		</CalendarProvider>
	);
}
