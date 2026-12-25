"use client";

import type { Day } from "@nzd/db/rules";
import { useRouter } from "next/navigation";
import { Cards } from "@/components/fields";
import { useCalendar } from "@/lib/dates";
import { CALENDARS } from "@/lib/format";

/** Kept in a cookie, so each device has its own. */
export function CalendarSetting({ today }: { today: Day }) {
	const router = useRouter();
	return (
		<Cards
			legend="Show dates in"
			name="calendar"
			value={useCalendar()}
			onChange={(calendar) => {
				// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API isn't in every browser.
				document.cookie = `calendar=${calendar};path=/;max-age=31536000;samesite=lax`;
				router.refresh();
			}}
			options={[
				{
					value: "gregorian",
					label: "Gregorian",
					hint: CALENDARS.gregorian.longDay(today),
				},
				{
					value: "ethiopian",
					label: "Ethiopian",
					hint: CALENDARS.ethiopian.longDay(today),
				},
			]}
		/>
	);
}
