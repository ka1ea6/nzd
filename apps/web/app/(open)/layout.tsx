import { SiteHeader } from "@/components/header";
import { CalendarProvider } from "@/lib/dates";
import { getCalendar } from "@/lib/me";

/** Pages that work without an account, when what's on them is public. */
export default async function OpenLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<CalendarProvider calendar={await getCalendar()}>
			<SiteHeader />
			<main className="mx-auto max-w-5xl pt-4 sm:pt-8">{children}</main>
		</CalendarProvider>
	);
}
