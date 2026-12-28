import { SiteHeader } from "@/components/header";
import { CalendarProvider } from "@/lib/dates";
import { getCalendar } from "@/lib/me";

/** Around every page of the app and the ones anyone can open, so it stays put between them. */
export default async function SiteLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<CalendarProvider calendar={await getCalendar()}>
			<SiteHeader />
			{children}
		</CalendarProvider>
	);
}
