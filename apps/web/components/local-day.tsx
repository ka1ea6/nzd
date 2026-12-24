"use client";

import type { Day } from "@nzd/db/rules";
import { useLocalDay } from "@/lib/use-local-day";

/** Keeps "today" right on pages that are otherwise built on the server. */
export function LocalDay({
	today,
	signedIn,
}: {
	today: Day;
	signedIn: boolean;
}) {
	useLocalDay(today, signedIn);
	return null;
}
